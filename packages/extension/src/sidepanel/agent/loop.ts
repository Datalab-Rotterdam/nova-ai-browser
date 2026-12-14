/**
 * The "Nova direct" agent: streams Nova chat completions, runs the browser tools the model
 * asks for (through the service worker) and feeds results back until the model answers.
 *
 * - Native OpenAI tool calls when the model supports them; text tool calls (`<tool_call>`)
 *   as fallback when the server rejects tools.
 * - Screenshots go back as `image_url` parts for vision models. Only the newest few images
 *   stay in the history, older ones become a placeholder, to bound context size.
 * - Before each request the history is compacted to fit the model's context window (older tool
 *   results shortened, then older turns summarized, then dropped); on an overflow error it is
 *   compacted harder and the request retried once.
 */
import { collectChatText, NovaAI, type ChatMessage } from '@datalabrotterdam/nova-sdk';
import { novaFetch } from '../../lib/novaAccount';
import {
    ChatStreamParser,
    createToolPayload,
    estimateTextTokens,
    fitToBudget,
    inputBudget,
    isContextOverflow,
    isToolCallingRejected,
    parseContextLimit,
    readUsage,
    resultText,
    errorResult,
    textResult,
    TOOL_DEFINITIONS,
    type RequestUsage,
    type ToolDefinition,
    type ToolResult
} from '@datalabrotterdam/nova-ai-browser-protocol';
import { PAGE_SCRIPTS } from '../../lib/build';
import { answerText, ASK_USER, ASK_USER_TOOL, parseQuestion, type Question } from './ask';
import { chatSystemPrompt, COMPACTION_PROMPT, systemPrompt } from './prompt';
import { hasAttachments } from '../attachments';
import { readOnlyRefusal } from './readonly';
import { t } from '../../lib/i18n/core';
import { parseTodos, TODO_WRITE, TODO_WRITE_TOOL, todosText, type TodoItem } from './todos';
import { panelUploadTool, UPLOAD_FILE } from './upload';

const KEPT_IMAGES = 2;
/** Starts a user message that steered a running answer; such messages are not the user's own prompts. */
export const STEERING_PREFIX = 'The user sent this while you were working (follow it, it may change the plan):\n';
const IMAGE_PLACEHOLDER = '[older screenshot removed to save context]';
/** Context window assumed for models that do not advertise one (nova-ai-vscode's default). */
const DEFAULT_CONTEXT_WINDOW = 32_768;
/** Share of the input budget at which the conversation is compacted. */
const COMPACT_THRESHOLD = 0.8;

export interface ToolCall {
    id: string;
    name: string;
    args: Record<string, unknown>;
}

export interface AgentEvents {
    text(delta: string): void;
    thinking(delta: string): void;
    toolStart(call: ToolCall): void;
    toolEnd(call: ToolCall, result: ToolResult): void;
    /** A model response finished; a new assistant bubble should start for the next one. */
    roundEnd(): void;
    notice(text: string): void;
    /** What one model request used (tokens), when the server reports it. */
    usage?(request: RequestUsage): void;
}

export interface AgentOptions {
    apiKey: string;
    baseUrl: string;
    model: string;
    vision: boolean;
    /** `reasoning_effort` sent with every request, for models that accept it. */
    effort?: string;
    maxRounds: number;
    /** The model's context window in tokens, when it advertises one. */
    contextWindow?: number;
    runTool(call: ToolCall): Promise<ToolResult>;
    /** True while read-only ("Ask") mode is on; checked on every call so the setting applies mid-chat. */
    readOnly?(): boolean;
    /**
     * False in chat mode: requests then carry no tools and a plain chat prompt. Checked before
     * every request, so switching the mode applies to a running chat. Defaults to true.
     */
    browser?(): boolean;
    /**
     * Shows a question from the `ask_user` tool and resolves with the answer, or undefined when
     * the user skipped it. Without it the model does not get the tool.
     */
    ask?(question: Question, signal: AbortSignal): Promise<string | undefined>;
    /** Shows the task list from the `todo_write` tool. Without it the model does not get the tool. */
    setTodos?(todos: TodoItem[]): void;
    /**
     * Messages the user sent while Nova works ("steering"). Called before every model call
     * after the first; they join the conversation as user messages.
     */
    takeSteering?(): string[];
    /** The conversation so far, e.g. of a restored chat or the agent before a model switch. */
    history?: ChatMessage[];
}

type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };

export class NovaBrowserAgent {
    private readonly client: NovaAI;
    public readonly history: ChatMessage[];
    private textTools = false;
    private lastSignature = '';
    private repeats = 0;
    private contextWindow: number;
    private readonly browserTools: readonly ToolDefinition[];

    public constructor(private readonly options: AgentOptions) {
        // Bind fetch: extension pages throw "Illegal invocation" for an unbound window.fetch.
        // A Nova account sign-in brings its own fetch, with a current token on every request.
        this.client = new NovaAI({ apiKey: options.apiKey, baseUrl: options.baseUrl, fetch: novaFetch(options.apiKey, options.baseUrl) });
        this.history = options.history ?? [];
        this.contextWindow = options.contextWindow ?? DEFAULT_CONTEXT_WINDOW;
        // Panel-only tools come with the panel's callbacks; external agents never see them.
        this.browserTools = [
            ...(PAGE_SCRIPTS ? TOOL_DEFINITIONS : TOOL_DEFINITIONS.filter((tool) => tool.name !== 'javascript_tool'))
                .map((tool) => (tool.name === UPLOAD_FILE ? panelUploadTool(tool) : tool)),
            ...(options.ask ? [ASK_USER_TOOL] : []),
            ...(options.setTodos ? [TODO_WRITE_TOOL] : [])
        ];
    }

    /** The tools of the next request: none in chat mode. */
    private get tools(): readonly ToolDefinition[] {
        return this.browsing ? this.browserTools : [];
    }

    private get browsing(): boolean {
        return this.options.browser?.() ?? true;
    }

    /** `prompt`: the user's words, or with attachments the parts of `promptContent`. */
    public async run(prompt: string | readonly unknown[], events: AgentEvents, signal: AbortSignal): Promise<void> {
        // A restored chat may end in tool calls that never ran (the panel closed mid-step).
        this.answerOpenToolCalls();
        this.history.push({ role: 'user', content: prompt });
        try {
            await this.loop(events, signal);
        } finally {
            this.answerOpenToolCalls();
        }
    }

    /**
     * After Stop or an error, every declared tool call still needs a result,
     * or the next request is rejected.
     */
    private answerOpenToolCalls(): void {
        const last = [...this.history].reverse().find((message) => message.role === 'assistant');
        const calls = (last?.tool_calls ?? []) as Array<{ id: string }>;
        const answered = new Set(this.history.filter((m) => m.role === 'tool').map((m) => m.tool_call_id));
        for (const call of calls) {
            if (!answered.has(call.id)) {
                this.history.push({ role: 'tool', tool_call_id: call.id, content: '(cancelled by the user)' });
            }
        }
    }

    private async loop(events: AgentEvents, signal: AbortSignal): Promise<void> {

        for (let round = 0; round < this.options.maxRounds; round++) {
            signal.throwIfAborted();
            if (round > 0) {
                for (const text of this.options.takeSteering?.() ?? []) {
                    this.addUserText(`${STEERING_PREFIX}${text}`);
                }
            }
            const response = await this.complete(events, signal);
            events.roundEnd();

            if (!response.calls.length) {
                return;
            }

            const images: ContentPart[] = [];
            const textResults: string[] = [];
            for (const call of response.calls) {
                signal.throwIfAborted();
                events.toolStart(call);
                const result = await this.runCall(call, signal);
                events.toolEnd(call, result);
                let text = this.resultForModel(result);

                // Small models can get stuck repeating one action; point it out so they change approach.
                const signature = JSON.stringify([call.name, call.args]);
                this.repeats = signature === this.lastSignature ? this.repeats + 1 : 1;
                this.lastSignature = signature;
                const repeatable = call.name === ASK_USER || call.name === TODO_WRITE || call.name === 'wait_for' || (call.name === 'computer' && (call.args.action === 'scroll' || call.args.action === 'wait'));
                if (this.repeats >= 3 && !repeatable) {
                    text += `\n\nNote: you have made this exact call ${this.repeats} times in a row. If the page is not changing, stop repeating it and try a different approach (other tool, ref, keyboard, or ask the user).`;
                }

                if (this.textTools) {
                    textResults.push(`Result of ${call.name}${result.isError ? ' (error)' : ''}:\n${text}`);
                } else {
                    this.history.push({ role: 'tool', tool_call_id: call.id, content: text });
                }
                for (const block of result.content) {
                    if (block.type === 'image' && this.options.vision) {
                        images.push({ type: 'text', text: `Screenshot from ${call.name} (${call.id}):` });
                        images.push({ type: 'image_url', image_url: { url: `data:${block.mimeType};base64,${block.data}` } });
                    }
                }
            }

            if (this.textTools) {
                this.history.push({ role: 'user', content: [{ type: 'text', text: textResults.join('\n\n') }, ...images] });
            } else if (images.length) {
                this.history.push({ role: 'user', content: images });
            }
        }

        events.notice(t.panel.notices.stepLimit(this.options.maxRounds));
    }

    /** Answers `ask_user` and `todo_write` in the panel; every other tool goes to the browser. */
    private async runCall(call: ToolCall, signal: AbortSignal): Promise<ToolResult> {
        const refusal = this.options.readOnly?.() ? readOnlyRefusal(call.name, call.args) : undefined;
        if (refusal) return errorResult(refusal);
        if (call.name === TODO_WRITE && this.options.setTodos) {
            try {
                const todos = parseTodos(call.args);
                this.options.setTodos(todos);
                return textResult(todosText(todos));
            } catch (error) {
                return errorResult((error as Error).message);
            }
        }
        if (call.name !== ASK_USER || !this.options.ask) {
            return this.options.runTool(call);
        }
        let question: Question;
        try {
            question = parseQuestion(call.args);
        } catch (error) {
            return errorResult((error as Error).message);
        }
        const answer = await this.options.ask(question, signal);
        // Stop while the question was open: end the run instead of telling the model it was skipped.
        signal.throwIfAborted();
        return textResult(answerText(answer));
    }

    /**
     * Adds user text, joining it to a user message that is already last (tool screenshots are
     * sent as a user message): some servers reject two user messages in a row.
     */
    private addUserText(text: string): void {
        const last = this.history[this.history.length - 1];
        if (last?.role === 'user') {
            const parts: ContentPart[] = Array.isArray(last.content)
                ? [...last.content as ContentPart[]]
                : [{ type: 'text', text: String(last.content ?? '') }];
            parts.push({ type: 'text', text });
            last.content = parts;
        } else {
            this.history.push({ role: 'user', content: text });
        }
    }

    private resultForModel(result: ToolResult): string {
        const text = resultText(result);
        const hasImage = result.content.some((block) => block.type === 'image');
        if (hasImage && !this.options.vision) {
            return `${text.replace(/\[image [^\]]+\]/g, '').trim()}\n(This model cannot see images. Use read_page, find or get_page_text instead.)`;
        }
        return text.replace(/\[image [^\]]+\]/g, hasImage ? '(image attached below)' : '').trim() || '(no output)';
    }

    private async complete(events: AgentEvents, signal: AbortSignal): Promise<{ calls: ToolCall[] }> {
        await this.compact(events, signal, COMPACT_THRESHOLD);
        try {
            return await this.stream(events, signal);
        } catch (error) {
            if (!this.textTools && isToolCallingRejected(error)) {
                // The model or server does not accept native tools: describe them in the prompt instead.
                this.textTools = true;
                events.notice(t.panel.notices.textTools);
                return this.stream(events, signal);
            }
            if (isContextOverflow(error)) {
                // The estimate or the advertised window was off: learn the real limit when the
                // server reports it, compact hard and retry once.
                this.contextWindow = Math.min(this.contextWindow, parseContextLimit(error) ?? Infinity);
                await this.compact(events, signal, 0, 0.75);
                return this.stream(events, signal);
            }
            throw error;
        }
    }

    /** Replaces the history with a compacted copy once it outgrows `threshold` of the input budget. */
    private async compact(events: AgentEvents, signal: AbortSignal, threshold: number, budgetShare = 1): Promise<void> {
        const fixed = estimateTextTokens(this.systemPrompt()) + (this.textTools ? 0 : estimateTextTokens(JSON.stringify(createToolPayload(this.tools).payload)));
        const budget = Math.max(1_024, Math.floor((inputBudget(this.contextWindow) - fixed) * budgetShare));
        const fitted = await fitToBudget(pruneImages(this.history, this.keptImages()), {
            budget,
            threshold,
            summarize: (transcript) => this.summarize(transcript, budget, signal)
        });
        if (fitted.stage === 'none') {
            return;
        }
        this.history.splice(0, this.history.length, ...fitted.messages);
        events.notice(t.panel.notices[fitted.stage]);
    }

    /** Asks the model for a summary of older turns, without tools. */
    private async summarize(transcript: string, budget: number, signal: AbortSignal): Promise<string> {
        // Leave room for the prompt itself and the summary.
        const maxChars = Math.max(2_000, Math.floor(budget * 0.6) * 3);
        const clipped = transcript.length > maxChars ? `[… earlier transcript omitted …]\n${transcript.slice(-maxChars)}` : transcript;
        return collectChatText(this.client.chat.completions.stream(
            { model: this.options.model, messages: [{ role: 'user', content: COMPACTION_PROMPT.replace('{transcript}', () => clipped) }] },
            { signal }
        ));
    }

    private systemPrompt(): string {
        if (!this.browsing) return chatSystemPrompt(new Date());
        return systemPrompt({ vision: this.options.vision, textTools: this.textTools, tools: this.tools, now: new Date(), readOnly: this.options.readOnly?.() ?? false });
    }

    private keptImages(): number {
        return this.options.vision ? KEPT_IMAGES : 0;
    }

    private async stream(events: AgentEvents, signal: AbortSignal): Promise<{ calls: ToolCall[] }> {
        const tools = createToolPayload(this.tools);
        const calls: ToolCall[] = [];
        let text = '';

        const parser = new ChatStreamParser(
            { callIdPrefix: `call_${Date.now().toString(36)}`, toolNames: tools.names },
            {
                text: (value) => {
                    text += value;
                    events.text(value);
                },
                thinking: (value) => events.thinking(value),
                toolCall: (id, name, args) => calls.push({ id, name, args })
            }
        );

        const messages: ChatMessage[] = [
            { role: 'system', content: this.systemPrompt() },
            ...pruneImages(this.history, this.keptImages())
        ];

        const stream = this.client.chat.completions.stream(
            {
                model: this.options.model,
                messages,
                ...(this.textTools ? {} : tools.payload),
                stream_options: { include_usage: true },
                ...(this.options.effort ? { reasoning_effort: this.options.effort } : {})
            },
            { signal }
        );
        let used: RequestUsage | undefined;
        for await (const event of stream) {
            if (event.type === 'chunk') {
                parser.pushChunk(event.data);
                used = readUsage(event.data) ?? used;
            }
        }
        if (used) events.usage?.(used);
        parser.end();

        if (this.textTools) {
            const written = calls.map((call) => `<tool_call>${JSON.stringify({ name: call.name, arguments: call.args })}</tool_call>`).join('\n');
            this.history.push({ role: 'assistant', content: [text, written].filter(Boolean).join('\n') || '(no response)' });
        } else {
            this.history.push({
                role: 'assistant',
                content: text || null,
                ...(calls.length ? {
                    tool_calls: calls.map((call) => ({
                        id: call.id,
                        type: 'function',
                        function: { name: tools.names.toNova(call.name), arguments: JSON.stringify(call.args) }
                    }))
                } : {})
            });
        }
        return { calls };
    }
}

/** Copies the history, replacing all but the newest `kept` images with a short placeholder. */
function pruneImages(history: readonly ChatMessage[], kept: number): ChatMessage[] {
    let remaining = kept;
    const result = [...history];
    for (let i = result.length - 1; i >= 0; i--) {
        const message = result[i];
        // Photos the user attached stay: only screenshots make way for newer ones.
        if (!Array.isArray(message.content) || hasAttachments(message.content)) continue;
        const parts = (message.content as ContentPart[]).map((part) => {
            if (part.type !== 'image_url') return part;
            if (remaining > 0) {
                remaining--;
                return part;
            }
            return { type: 'text', text: IMAGE_PLACEHOLDER } as ContentPart;
        });
        result[i] = { ...message, content: parts };
    }
    return result;
}

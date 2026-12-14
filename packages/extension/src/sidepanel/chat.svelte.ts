import { addUsage, EMPTY_USAGE, errorResult, modelCapabilities, type PanelEvent, type ToolResult, type Usage } from '@datalabrotterdam/nova-ai-browser-protocol';
import { NovaAI, NovaAIError, type ChatMessage, type ModelResponse } from '@datalabrotterdam/nova-sdk';
import { answerPermission, callTool, releaseTabs, setAgentRunning } from '../lib/bridge';
import { latestSession, loadSession, saveSession, type StoredSession } from '../lib/sessions';
import { saveSettings, type Settings } from '../lib/settings';
import { NOVA_ACCOUNT_KEY, novaAccount, novaFetch, SignInEndedError, useGateway } from '../lib/novaAccount';
import { locale, t } from '../lib/i18n/core';
import { ASK_USER, type Question } from './agent/ask';
import { TODO_WRITE, type TodoItem } from './agent/todos';
import { NovaBrowserAgent, type ToolCall } from './agent/loop';
import { rewindHistory } from './rewind';
import { effortToSend } from '../lib/effort';
import { promptContent, type Attachment } from './attachments';
import { attachmentFiles, UPLOAD_FILE } from './agent/upload';

export type ChatItem =
    /** `steered`: sent while Nova was working and handed to it at its next step. */
    /** `attachments`: photos and documents sent with it. */
    | { kind: 'user'; id: number; text: string; steered?: boolean; attachments?: Attachment[] }
    | { kind: 'assistant'; id: number; text: string }
    /** The model's reasoning; `durationMs` is set once it is done. */
    | { kind: 'thinking'; id: number; text: string; durationMs?: number }
    | { kind: 'tool'; id: number; call: ToolCall; result?: ToolResult }
    /**
     * A question from the ask_user tool. `closed`: Nova stopped (or the panel closed) before
     * the user answered.
     */
    | (Question & { kind: 'question'; id: number; status: 'pending' | 'answered' | 'skipped' | 'closed'; answer?: string })
    | {
        kind: 'permission';
        id: number;
        requestId: string;
        /**
         * "site": may Nova use this site; "agent": may this external agent use the browser;
         * "upload": may these local files be uploaded to this site; "action": may Nova do this irreversible thing (summary is the element).
         */
        subject: 'site' | 'agent' | 'upload' | 'action';
        /** For upload prompts: the absolute file paths. */
        files?: string[];
        /** The site's origin or the agent's name. */
        target: string;
        /** For site prompts on behalf of an external agent. */
        agent?: string;
        tool: string;
        summary: string;
        answered?: string;
    }
    | { kind: 'notice'; id: number; text: string; tone: 'info' | 'error' };

/**
 * A message typed while Nova works (same model as nova-ai-vscode's composer queue):
 * "steer" is handed to Nova at its next step, "queue" runs as the next prompt after the reply.
 */
export interface QueuedMessage {
    id: number;
    text: string;
    mode: 'steer' | 'queue';
    /** Only a message without attachments can steer: steering is text the loop adds. */
    attachments?: Attachment[];
}

let nextId = 1;

/** Nova AI Desktop's dictation context: what language to expect, without forcing it. */
const DICTATION_CONTEXT = {
    nl: 'Dit is een dictatie, meestal in het Nederlands, soms met woorden of zinnen in een andere taal.',
    en: 'This is dictation, usually in English, sometimes with words or sentences in another language.'
} as const;

type QuestionItem = Extract<ChatItem, { kind: 'question' }>;

export class ChatSession {
    items = $state<ChatItem[]>([]);
    running = $state(false);
    /** Nova's task list (todo_write); empty when there is none or the user closed it. */
    todos = $state<TodoItem[]>([]);
    /** Tokens and cost of this chat so far. */
    usage = $state<Usage>(EMPTY_USAGE);
    /** The ask_user question waiting for an answer. */
    question = $state<QuestionItem | undefined>();
    models = $state<ModelResponse[]>([]);
    modelsError = $state<string | undefined>();
    queue = $state<QueuedMessage[]>([]);

    /** Read-only ("Ask") mode, copied from the settings at every send so it applies to a running chat. */
    private readOnlyMode = false;
    /** False in chat mode, copied from the settings at every send like `readOnlyMode`. */
    private browserMode = true;
    private agent: NovaBrowserAgent | undefined;
    /** Set when the user pressed Stop: queued messages then wait instead of running automatically. */
    private stoppedByUser = false;
    private lastSettings: Settings | undefined;
    private agentKey = '';
    private controller: AbortController | undefined;
    private sessionId = $state<string>(crypto.randomUUID());
    private createdAt = Date.now();
    /** The model conversation of a restored chat, until the first run creates an agent with it. */
    private restoredHistory: ChatMessage[] | undefined;
    /** Hands the answer to the waiting ask_user call. */
    private resolveQuestion: ((answer: string | undefined) => void) | undefined;

    /** Reopens the most recent chat, e.g. after the panel was closed. */
    async restore(): Promise<void> {
        const session = await latestSession();
        if (session) this.show(session);
    }

    /** Switches to a saved chat; not while Nova works. Returns whether it did. */
    async open(id: string): Promise<boolean> {
        const session = this.running ? undefined : await loadSession(id);
        if (!session) return false;
        this.newChat();
        this.show(session);
        return true;
    }

    get id(): string {
        return this.sessionId;
    }

    private show(session: StoredSession): void {
        for (const item of session.items) {
            nextId = Math.max(nextId, item.id + 1);
        }
        const items: ChatItem[] = [];
        for (const item of session.items) {
            // Prompts and tool calls that were open when the panel closed cannot finish any more.
            if (item.kind === 'permission' && !item.answered) item.answered = t.panel.permission.expired;
            if (item.kind === 'tool' && !item.result) item.result = errorResult('Interrupted: the side panel was closed.');
            if (item.kind === 'question' && item.status === 'pending') item.status = 'closed';
            // Chats saved before thinking had its own item kept it on the answer.
            const legacy = item as ChatItem & { thinking?: string };
            if (item.kind === 'assistant' && legacy.thinking !== undefined) {
                if (legacy.thinking.trim()) items.push({ kind: 'thinking', id: nextId++, text: legacy.thinking });
                delete legacy.thinking;
                if (!item.text.trim()) continue;
            }
            items.push(item);
        }
        this.items = items;
        this.sessionId = session.id;
        this.createdAt = session.createdAt;
        this.restoredHistory = session.history;
        this.todos = session.todos ?? [];
        this.usage = session.usage ?? EMPTY_USAGE;
    }

    private save(): void {
        const first = this.items.find((item) => item.kind === 'user');
        if (!first) return;
        void saveSession({
            id: this.sessionId,
            title: (first.text || first.attachments?.map((attachment) => attachment.name).join(', ') || '').slice(0, 80),
            createdAt: this.createdAt,
            updatedAt: Date.now(),
            model: this.lastSettings?.model ?? '',
            items: this.items,
            history: this.agent?.history ?? this.restoredHistory ?? [],
            ...(this.todos.length ? { todos: this.todos } : {}),
            ...(this.usage.requests ? { usage: $state.snapshot(this.usage) } : {})
        }).catch(() => undefined);
    }

    /** Shows a line in the conversation. */
    notify(text: string, tone: 'info' | 'error' = 'info'): void {
        this.push({ kind: 'notice', id: 0, text, tone });
    }

    setReadOnly(on: boolean): void {
        this.readOnlyMode = on;
    }

    async loadModels(settings: Settings): Promise<void> {
        this.modelsError = undefined;
        if (!settings.apiKey) {
            this.models = [];
            return;
        }
        try {
            const client = new NovaAI({ apiKey: settings.apiKey, baseUrl: settings.baseUrl, fetch: novaFetch(settings.apiKey, settings.baseUrl) });
            const list = await client.models.list();
            this.models = list.data.filter((model) => model.enabled !== false);
        } catch (error) {
            this.models = [];
            this.modelsError = error instanceof NovaAIError && error.status === 401
                ? t.panel.notices.modelsKeyRejected
                : t.panel.notices.modelsFailed(error instanceof Error ? error.message : String(error));
        }
    }

    /**
     * The model that turns speech into text, as Nova AI Desktop picks it: Turbo first, since Nova
     * runs it behind a proxy that cuts long audio in pauses.
     */
    get transcriptionModel(): string | undefined {
        const hears = (model: ModelResponse) => (model.capabilities ?? []).some((item) => /transcription/i.test(item));
        return (this.models.find((model) => hears(model) && /turbo/i.test(model.id)) ?? this.models.find(hears))?.id;
    }

    /** Turns a dictated recording into text with Nova's speech-to-text model. */
    async transcribe(audio: Blob, settings: Settings): Promise<string> {
        const model = this.transcriptionModel;
        if (!model) throw new Error(t.panel.dictation.noModel);
        const client = new NovaAI({ apiKey: settings.apiKey, baseUrl: settings.baseUrl, fetch: novaFetch(settings.apiKey, settings.baseUrl) });
        // A hint, not a forced language: speech in another language still comes through.
        const prompt = DICTATION_CONTEXT[locale()];
        const create = (withPrompt: boolean) => client.audio.transcriptions.create({
            model,
            file: audio,
            filename: `dictation.${audio.type.includes('mp4') ? 'm4a' : 'webm'}`,
            ...(withPrompt ? { prompt } : {})
        });
        try {
            return String((await create(true)).text ?? '').trim();
        } catch (error) {
            // Nova's Whisper fails with a 500 on a recording without speech when a prompt comes
            // along; without the prompt it hears nothing, as it should (as in Nova AI Desktop).
            if (!(error instanceof NovaAIError) || error.status !== 500) throw error;
            return String((await create(false)).text ?? '').trim();
        }
    }

    /** Signs in with the person's Nova account on Nova's page, then connects as connect() does. */
    /** Resolves with why it did not work, undefined once connected, or null when the person closed Nova's window. */
    async signInWithNova(settings: Settings): Promise<string | undefined | null> {
        try {
            useGateway(settings.baseUrl);
            await novaAccount.signIn();
        } catch (error) {
            // Closing Nova's window is not an error worth showing.
            if (error instanceof SignInEndedError && error.code === 'cancelled') return null;
            return error instanceof Error ? error.message : String(error);
        }
        return this.connect(NOVA_ACCOUNT_KEY, settings);
    }

    /**
     * Checks a key (or the Nova sign-in, for NOVA_ACCOUNT_KEY) against the Nova API and saves it,
     * picking a default model that can use tools and see screenshots when the current one is missing.
     */
    async connect(apiKey: string, settings: Settings): Promise<string | undefined> {
        try {
            const client = new NovaAI({ apiKey, baseUrl: settings.baseUrl, fetch: novaFetch(apiKey, settings.baseUrl) });
            const models = (await client.models.list()).data.filter((model) => model.enabled !== false);
            const usable = models.filter((model) => modelCapabilities(model).toolCalling);
            const current = models.find((model) => model.id === settings.model);
            const model = current?.id
                ?? usable.find((m) => modelCapabilities(m).imageInput)?.id
                ?? usable[0]?.id
                ?? models.find((m) => !(m.capabilities ?? []).some((c) => /embedding|audio/.test(c)))?.id
                ?? '';
            this.models = models;
            this.modelsError = undefined;
            // A key replaces a Nova sign-in, and the other way round.
            if (apiKey !== NOVA_ACCOUNT_KEY) await novaAccount.signOut();
            await saveSettings({ apiKey, model });
            return undefined;
        } catch (error) {
            if (apiKey === NOVA_ACCOUNT_KEY) return error instanceof Error ? error.message : String(error);
            return error instanceof NovaAIError && (error.status === 401 || error.status === 403)
                ? t.panel.notices.keyRejected
                : t.panel.notices.unreachable(error instanceof Error ? error.message : String(error));
        }
    }

    visionFor(settings: Settings): boolean {
        if (settings.vision !== 'auto') return settings.vision === 'on';
        const model = this.models.find((m) => m.id === settings.model);
        return model ? modelCapabilities(model).imageInput : false;
    }

    newChat(): void {
        this.stop();
        this.items = [];
        this.queue = [];
        this.todos = [];
        this.usage = EMPTY_USAGE;
        this.agent = undefined;
        this.restoredHistory = undefined;
        this.sessionId = crypto.randomUUID();
        this.createdAt = Date.now();
        void releaseTabs();
    }

    stop(reason?: string): void {
        if (!this.controller) return;
        this.stoppedByUser = true;
        this.controller.abort(new DOMException(reason ?? 'Stopped', 'AbortError'));
        this.controller = undefined;
        if (reason) this.push({ kind: 'notice', id: 0, text: reason, tone: 'info' });
    }

    handleEvent(event: PanelEvent): void {
        switch (event.type) {
            case 'agent/stop':
                this.stop(this.running ? event.reason : undefined);
                break;
            case 'permission/request':
                this.push(event.kind === 'agent'
                    ? { kind: 'permission', id: 0, requestId: event.id, subject: 'agent', target: event.client.name, tool: event.tool, summary: event.summary }
                    : event.kind === 'action'
                        ? { kind: 'permission', id: 0, requestId: event.id, subject: 'action', target: event.origin, agent: event.agent, tool: event.tool, summary: event.element }
                    : event.kind === 'upload'
                        ? { kind: 'permission', id: 0, requestId: event.id, subject: 'upload', target: event.origin, agent: event.agent, files: event.files, tool: event.tool, summary: event.summary }
                        : { kind: 'permission', id: 0, requestId: event.id, subject: 'site', target: event.origin, agent: event.agent, tool: event.tool, summary: event.summary });
                break;
            case 'permission/resolved':
                for (const item of this.items) {
                    if (item.kind === 'permission' && item.requestId === event.id && !item.answered) item.answered = event.timedOut ? t.panel.permission.timedOut : t.panel.permission.answered;
                }
                break;
        }
    }

    async answer(item: Extract<ChatItem, { kind: 'permission' }>, decision: 'once' | 'always' | 'deny'): Promise<void> {
        const words = t.panel.permission;
        item.answered = decision === 'deny' ? words.denied
            : decision === 'always' ? words.alwaysAllowed
                : item.subject === 'agent' ? words.allowedUntilClose
                    : item.subject === 'upload' ? words.uploadAllowed : item.subject === 'action' ? words.actionAllowed : words.allowedForTask;
        await answerPermission(item.requestId, decision);
    }

    /**
     * Shows an ask_user question and waits for the answer (undefined when skipped). Stop closes
     * it; the agent then ends the run.
     */
    ask(question: Question, signal: AbortSignal): Promise<string | undefined> {
        return new Promise((resolve) => {
            const item = this.push({ kind: 'question', id: 0, ...question, status: 'pending' }) as QuestionItem;
            const onAbort = () => this.closeQuestion(item, 'closed', undefined);
            signal.addEventListener('abort', onAbort, { once: true });
            this.question = item;
            this.resolveQuestion = (answer) => {
                signal.removeEventListener('abort', onAbort);
                resolve(answer);
            };
            this.save();
        });
    }

    /** The user closed the task list; Nova's next update shows it again. */
    /**
     * Edits a message the user sent and runs again from there: the message and everything after
     * it leave the chat (and the model's conversation), and the new text is sent in its place.
     * What Nova already did in the browser stays done.
     */
    async edit(item: Extract<ChatItem, { kind: 'user' }>, text: string, settings: Settings): Promise<void> {
        const index = this.items.findIndex((candidate) => candidate.id === item.id);
        if (this.running || index < 0 || item.steered || (!text.trim() && !item.attachments?.length)) return;
        const before = this.items.slice(0, index);
        const history = rewindHistory(this.agent?.history ?? this.restoredHistory ?? [], before, item.text);
        if (this.agent) this.agent.history.splice(0, this.agent.history.length, ...history);
        else this.restoredHistory = history;
        this.items = before;
        this.queue = [];
        this.todos = [];
        this.save();
        await this.send(text, settings, item.attachments);
    }

    /**
     * Answers the last message again (with the model and settings chosen now): as editing it
     * without changes. A message sent to steer belongs to the run before it, so that run's
     * message is sent again.
     */
    async regenerate(settings: Settings): Promise<void> {
        const item = this.items.findLast((candidate): candidate is Extract<ChatItem, { kind: 'user' }> =>
            candidate.kind === 'user' && !candidate.steered);
        if (item) await this.edit(item, item.text, settings);
    }

    dismissTodos(): void {
        this.todos = [];
        this.save();
    }

    /** The user's answer to the open question; empty skips it. */
    answerQuestion(item: QuestionItem, answer: string | undefined): void {
        const text = answer?.trim();
        this.closeQuestion(item, text ? 'answered' : 'skipped', text || undefined);
    }

    private closeQuestion(item: QuestionItem, status: QuestionItem['status'], answer: string | undefined): void {
        if (!this.question || this.question.id !== item.id) return;
        const resolve = this.resolveQuestion;
        this.question.status = status;
        if (answer !== undefined) this.question.answer = answer;
        this.question = undefined;
        this.resolveQuestion = undefined;
        resolve?.(answer);
        this.save();
    }

    /** Sends a message, or queues it as steering when Nova is already working. */
    async send(text: string, settings: Settings, attachments: Attachment[] = []): Promise<void> {
        const prompt = text.trim();
        if (!prompt && !attachments.length) return;
        if (attachments.some((attachment) => attachment.kind === 'image') && !this.visionFor(settings)) {
            this.notify(t.panel.attach.noVision, 'error');
            return;
        }
        this.readOnlyMode = settings.readOnly;
        this.browserMode = settings.chatMode !== 'chat';
        // A pending question is answered by whatever the user types.
        if (this.question && !attachments.length) {
            this.answerQuestion(this.question, prompt);
            return;
        }
        if (this.running) {
            this.queue.push(attachments.length
                ? { id: nextId++, text: prompt, mode: 'queue', attachments }
                : { id: nextId++, text: prompt, mode: 'steer' });
            return;
        }
        this.stoppedByUser = false;
        await this.run(prompt, settings, false, attachments);
    }

    setQueueMode(id: number, mode: QueuedMessage['mode']): void {
        this.queue = this.queue.map((item) => (item.id === id && !item.attachments?.length ? { ...item, mode } : item));
    }

    removeQueued(id: number): void {
        this.queue = this.queue.filter((item) => item.id !== id);
    }

    /** While Nova works: steer with it right away. Otherwise: run it now. */
    async sendQueuedNow(id: number, settings: Settings): Promise<void> {
        const item = this.queue.find((candidate) => candidate.id === id);
        if (!item) return;
        this.queue = this.queue.filter((candidate) => candidate !== item);
        if (this.running) {
            this.queue = [item.attachments?.length ? item : { ...item, mode: 'steer' }, ...this.queue];
            return;
        }
        this.stoppedByUser = false;
        await this.run(item.text, settings, false, item.attachments);
    }

    /** Hands steering messages to the running loop and shows them in the transcript. */
    private takeSteering(): string[] {
        const steering = this.queue.filter((item) => item.mode === 'steer');
        if (!steering.length) return [];
        this.queue = this.queue.filter((item) => item.mode !== 'steer');
        for (const item of steering) {
            this.push({ kind: 'user', id: 0, text: item.text, steered: true });
        }
        return steering.map((item) => item.text);
    }

    /**
     * After a reply, runs the next waiting message: steering that arrived too late for the
     * finished run goes first, then queued follow-ups. Nothing runs automatically after Stop.
     */
    private drainQueue(): void {
        if (this.running || this.stoppedByUser || !this.queue.length || !this.lastSettings) return;
        const next = this.queue.find((item) => item.mode === 'steer') ?? this.queue[0];
        this.queue = this.queue.filter((item) => item !== next);
        const settings = this.lastSettings;
        setTimeout(() => void this.run(next.text, settings, next.mode === 'steer', next.attachments), 0);
    }

    /** A browser tool; upload_file with `attachments` gets the bytes of the files the user added. */
    private async runTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
        if (name !== UPLOAD_FILE || args.attachments === undefined) return callTool(name, args, 'sidepanel');
        const added = this.items.flatMap((item) => (item.kind === 'user' ? item.attachments ?? [] : []));
        try {
            const { attachments, ...rest } = args;
            return await callTool(name, { ...rest, files: await attachmentFiles(attachments, added) }, 'sidepanel');
        } catch (error) {
            return errorResult(error instanceof Error ? error.message : String(error));
        }
    }

    private async run(prompt: string, settings: Settings, steered: boolean, attachments: Attachment[] = []): Promise<void> {
        if (this.running) return;
        this.lastSettings = settings;
        this.browserMode = settings.chatMode !== 'chat';
        if (!settings.apiKey || !settings.model) {
            this.push({ kind: 'notice', id: 0, text: t.panel.notices.signInFirst, tone: 'error' });
            return;
        }

        const vision = this.visionFor(settings);
        const model = this.models.find((m) => m.id === settings.model);
        const contextWindow = model ? modelCapabilities(model).contextWindow : undefined;
        const effort = effortToSend(model, settings.effort, settings.chatMode);
        const key = JSON.stringify([settings.apiKey, settings.baseUrl, settings.model, vision, contextWindow, effort, settings.maxRounds]);
        if (!this.agent || key !== this.agentKey) {
            this.agent = new NovaBrowserAgent({
                apiKey: settings.apiKey,
                baseUrl: settings.baseUrl,
                model: settings.model,
                vision,
                contextWindow,
                effort,
                maxRounds: settings.maxRounds,
                runTool: (call) => this.runTool(call.name, call.args),
                readOnly: () => this.readOnlyMode,
                browser: () => this.browserMode,
                ask: (question, signal) => this.ask(question, signal),
                setTodos: (todos) => {
                    this.todos = todos;
                    this.save();
                },
                takeSteering: () => this.takeSteering(),
                // Keep the conversation when settings change (e.g. another model) or a chat was restored.
                history: this.agent?.history ?? this.restoredHistory
            });
            this.agentKey = key;
            this.restoredHistory = undefined;
        }

        this.push({ kind: 'user', id: 0, text: prompt, ...(steered ? { steered } : {}), ...(attachments.length ? { attachments } : {}) });
        this.running = true;
        this.controller = new AbortController();
        const signal = this.controller.signal;
        // A plain chat does not touch the browser, so the tabs show no "Nova is working".
        if (this.browserMode) await setAgentRunning(true);

        // Thinking and answer text of the current model response, each its own item, in the order they arrive.
        let current: Extract<ChatItem, { kind: 'assistant' }> | undefined;
        let thought: { item: Extract<ChatItem, { kind: 'thinking' }>; startedAt: number } | undefined;
        const endThinking = () => {
            if (thought) thought.item.durationMs = Date.now() - thought.startedAt;
            thought = undefined;
        };
        const endResponse = () => {
            endThinking();
            if (current && !current.text.trim()) {
                const blank = current;
                this.items = this.items.filter((item) => item.id !== blank.id);
            }
            current = undefined;
        };
        const toolItems = new Map<string, Extract<ChatItem, { kind: 'tool' }>>();

        try {
            await this.agent.run(promptContent(prompt, attachments), {
                text: (delta) => {
                    endThinking();
                    current ??= this.push({ kind: 'assistant', id: 0, text: '' }) as Extract<ChatItem, { kind: 'assistant' }>;
                    current.text += delta;
                },
                thinking: (delta) => {
                    if (!thought) {
                        // Thinking after some answer text starts a new step below it.
                        current = undefined;
                        thought = { item: this.push({ kind: 'thinking', id: 0, text: '' }) as Extract<ChatItem, { kind: 'thinking' }>, startedAt: Date.now() };
                    }
                    thought.item.text += delta;
                },
                toolStart: (call) => {
                    endResponse();
                    // A question gets its own card (see ask), not a tool card.
                    // The task list has its own strip above the composer.
                    if (call.name === ASK_USER || call.name === TODO_WRITE) return;
                    toolItems.set(call.id, this.push({ kind: 'tool', id: 0, call }) as Extract<ChatItem, { kind: 'tool' }>);
                },
                toolEnd: (call, result) => {
                    const item = toolItems.get(call.id);
                    if (item) item.result = result;
                    this.save();
                },
                roundEnd: () => {
                    endResponse();
                    this.save();
                },
                notice: (text) => { this.push({ kind: 'notice', id: 0, text, tone: 'info' }); },
                usage: (request) => {
                    const model = this.models.find((candidate) => candidate.id === settings.model);
                    this.usage = addUsage(this.usage, request, model && {
                        inputPer1m: model.input_cost_per_1m,
                        outputPer1m: model.output_cost_per_1m,
                        currency: model.currency
                    });
                    this.save();
                }
            }, signal);
        } catch (error) {
            if (!signal.aborted) {
                const message = error instanceof NovaAIError
                    ? t.panel.notices.apiError(error.status, error.message)
                    : error instanceof Error ? error.message : String(error);
                this.push({ kind: 'notice', id: 0, text: message, tone: 'error' });
            }
        } finally {
            endResponse();
            this.running = false;
            this.controller = undefined;
            this.save();
            await setAgentRunning(false);
            this.drainQueue();
        }
    }

    private push(item: ChatItem): ChatItem {
        item.id = nextId++;
        this.items.push(item);
        // Return the proxied item so later mutations are reactive.
        return this.items[this.items.length - 1];
    }
}


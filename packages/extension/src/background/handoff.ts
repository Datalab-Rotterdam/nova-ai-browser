/**
 * A conversation another Nova app hands over (Nova AI Desktop's `hand_off_to_browser`): Nova in
 * the side panel carries it on as a chat of its own, and the user goes on there. The other app
 * follows that chat as a subagent with `hand_off_status`, and sends the user's later messages
 * into it with `hand_off_task` and the hand-over's id. Only external agents call these; they are
 * not browser tools, so the panel's own agent never sees them.
 *
 * The side panel only opens on a user gesture. With a panel open the chat starts there at once;
 * otherwise a small window asks the user, and its button opens the panel.
 */
import { errorResult, textResult, type AgentClient, type ToolResult } from '@datalabrotterdam/nova-ai-browser-protocol';
import { getHandoff, HAND_OFF_STATUS_TOOL, HAND_OFF_TOOL, PENDING_TASK, updateHandoff, type HandoffState, type PendingTask } from '../lib/handoff';
import { loadSession } from '../lib/sessions';
import { ensureAgentAllowed } from './agents';

export { HAND_OFF_STATUS_TOOL, HAND_OFF_TOOL };

/** The windows with an open panel; the service worker's index keeps them. */
let panelWindows: () => number[] = () => [];

export function setPanelWindows(fn: () => number[]): void {
    panelWindows = fn;
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/**
 * `task`: the task, or with `handoff` (the id an earlier call gave) the user's next message in
 * that chat. `context`: the conversation so far in the other app, for a new hand-over.
 */
export async function handOff(args: Record<string, unknown>, client: AgentClient): Promise<ToolResult> {
    const task = text(args.task, 8_000);
    if (!task) return errorResult('Give "task": what Nova should do in the browser, complete enough to start without this chat.');
    await ensureAgentAllowed(client, HAND_OFF_TOOL, task.slice(0, 120));

    // A later message goes into the chat of its hand-over, as long as the panel has it.
    const earlier = text(args.handoff, 64);
    const state = earlier ? await getHandoff(earlier) : undefined;
    const id = state?.sessionId ? earlier : crypto.randomUUID();
    const context = state?.sessionId ? '' : text(args.context, 12_000);

    const open = panelWindows();
    const focused = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => undefined);
    const preferred = state?.windowId ?? focused?.id;
    const windowId = preferred !== undefined && open.includes(preferred) ? preferred : (open[0] ?? focused?.id);
    const pending: PendingTask = {
        handoff: id,
        task,
        from: client.name,
        at: Date.now(),
        ...(context ? { context } : {}),
        ...(windowId !== undefined ? { windowId } : {}),
        ...(state?.sessionId ? { sessionId: state.sessionId } : {})
    };
    await updateHandoff(id, { status: 'waiting', from: client.name });
    await chrome.storage.session.set({ [PENDING_TASK]: pending });
    if (windowId !== undefined) await chrome.windows.update(windowId, { focused: true }).catch(() => undefined);

    const started = windowId !== undefined && open.includes(windowId);
    if (!started) {
        const params = new URLSearchParams({ from: client.name, task, handoff: id, ...(windowId !== undefined ? { window: String(windowId) } : {}) });
        await chrome.windows.create({
            url: chrome.runtime.getURL(`src/handoff/index.html?${params}`),
            type: 'popup',
            width: 440,
            height: 340,
            focused: true
        });
    }
    return textResult(JSON.stringify({
        handoff: id,
        status: started ? 'running' : 'waiting',
        note: started
            ? 'Nova took it over in the side panel of the user’s browser. Follow it with hand_off_status; do not use the browser for it yourself.'
            : 'The user’s browser asks them to continue in Nova; it starts when they click Continue. Follow it with hand_off_status; do not use the browser for it yourself.'
    }));
}

export interface HandoffReport {
    /** `interrupted`: the panel was closed while Nova worked; `unknown`: no such hand-over (the browser restarted). */
    status: HandoffState['status'] | 'interrupted' | 'unknown';
    /** The latest step, last: tool calls since the user's last message. */
    steps: string[];
    /** A question Nova asks the user in the panel, waiting for an answer. */
    question?: string;
    /** A permission Nova waits for in the panel. */
    permission?: string;
    /** What Nova answered to the last message, so far. */
    answer?: string;
    /** Changes whenever anything above does; give it as `since` to wait for the next change. */
    updatedAt: number;
}

async function report(id: string): Promise<HandoffReport> {
    const state = await getHandoff(id);
    if (!state) return { status: 'unknown', steps: [], updatedAt: 0 };
    const session = state.sessionId ? await loadSession(state.sessionId) : undefined;
    const items = session?.items ?? [];
    const after = items.slice(items.findLastIndex((item) => item.kind === 'user') + 1);
    const steps = after.flatMap((item) => {
        if (item.kind !== 'tool') return [];
        const args = item.call.args as Record<string, unknown>;
        const detail = String(args.url ?? args.text ?? args.query ?? args.action ?? '').slice(0, 80);
        return [`${item.call.name}${detail ? ` ${detail}` : ''}`];
    });
    const question = after.find((item) => item.kind === 'question' && item.status === 'pending');
    const permission = after.find((item) => item.kind === 'permission' && !item.answered);
    const answer = after.filter((item) => item.kind === 'assistant').map((item) => item.text.trim()).filter(Boolean).join('\n\n');
    // Closed while Nova worked: the chat cannot finish.
    const gone = state.status === 'running' && state.windowId !== undefined && !panelWindows().includes(state.windowId);
    return {
        status: gone ? 'interrupted' : state.status,
        steps: steps.slice(-8),
        ...(question?.kind === 'question' ? { question: question.question } : {}),
        ...(permission?.kind === 'permission' ? { permission: `${permission.target}: ${permission.summary}` } : {}),
        ...(answer ? { answer: answer.slice(-6_000) } : {}),
        updatedAt: Math.max(state.updatedAt, session?.updatedAt ?? 0)
    };
}

/**
 * How far the hand-over `handoff` got. With `since` (an earlier `updatedAt`), waits up to `wait`
 * seconds (at most 25) for something to change, so the caller can follow it without hurrying.
 */
export async function handOffStatus(args: Record<string, unknown>, client: AgentClient): Promise<ToolResult> {
    const id = text(args.handoff, 64);
    if (!id) return errorResult('Give "handoff": the id hand_off_task gave.');
    await ensureAgentAllowed(client, HAND_OFF_STATUS_TOOL, id);
    const since = typeof args.since === 'number' ? args.since : undefined;
    const wait = Math.min(25, Math.max(0, typeof args.wait === 'number' ? args.wait : 0));
    const deadline = Date.now() + wait * 1000;
    for (;;) {
        const now = await report(id);
        const settled = now.status !== 'waiting' && now.status !== 'running';
        if (since === undefined || now.updatedAt > since || settled || Date.now() >= deadline) return textResult(JSON.stringify(now));
        await new Promise((resolve) => setTimeout(resolve, 750));
    }
}

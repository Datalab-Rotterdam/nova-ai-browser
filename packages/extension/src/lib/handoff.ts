/**
 * Tasks another Nova app hands over to the side panel (background/handoff.ts), and how far each
 * got. A hand-over is a chat in the panel: the app that handed it over follows it as a subagent
 * (`hand_off_status`), and sends the user's later messages into the same chat.
 */
export const HAND_OFF_TOOL = 'hand_off_task';
export const HAND_OFF_STATUS_TOOL = 'hand_off_status';
/** Session storage key of the task waiting for a panel (see sidepanel/App.svelte). */
export const PENDING_TASK = 'pendingTask';
/** Session storage key of every hand-over's state, by id. */
const HANDOFFS = 'handoffs';
/** A task nobody picked up after this long is dropped. */
export const PENDING_TASK_MS = 10 * 60_000;

export interface PendingTask {
    /** The hand-over it belongs to. */
    handoff: string;
    /** What the user's message to Nova says: the task, or a later message in the same chat. */
    task: string;
    /** The conversation in the other app so far, for a new hand-over. */
    context?: string;
    /** The app that handed it over, such as "Nova AI Desktop". */
    from: string;
    at: number;
    /** The window whose panel runs it. */
    windowId?: number;
    /** A later message: the panel's chat it goes into. */
    sessionId?: string;
}

/**
 * `waiting`: for the user to open the panel; `running`: Nova works on it; `done`: Nova answered
 * (or the user stopped it); `declined`: the user chose "Not now"; `unavailable`: the panel cannot
 * run it, as Nova is not connected there (no API key).
 */
export type HandoffStatus = 'waiting' | 'running' | 'done' | 'declined' | 'unavailable';

export interface HandoffState {
    status: HandoffStatus;
    from: string;
    /** The panel's chat, once a panel took it. */
    sessionId?: string;
    /** The window of that panel. */
    windowId?: number;
    updatedAt: number;
}

async function allHandoffs(): Promise<Record<string, HandoffState>> {
    return ((await chrome.storage.session.get(HANDOFFS))[HANDOFFS] ?? {}) as Record<string, HandoffState>;
}

export async function getHandoff(id: string): Promise<HandoffState | undefined> {
    return (await allHandoffs())[id];
}

export async function updateHandoff(id: string, patch: Partial<HandoffState>): Promise<void> {
    const all = await allHandoffs();
    const before = all[id] ?? { status: 'waiting', from: '', updatedAt: 0 };
    all[id] = { ...before, ...patch, updatedAt: Date.now() };
    await chrome.storage.session.set({ [HANDOFFS]: all });
}

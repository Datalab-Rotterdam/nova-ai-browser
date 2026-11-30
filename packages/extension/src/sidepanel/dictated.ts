// Plain helpers for dictation, apart from the recorder so the unit tests can load them.

/** `1:05` for 65 seconds. */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Adds dictated text to what is already typed, at the caret when there is one. */
export function insertDictated(current: string, dictated: string, caret?: number | null) {
    const at = caret ?? current.length;
    const before = current.slice(0, at);
    const after = current.slice(at);
    const left = before && !/\s$/.test(before) ? ' ' : '';
    const right = after && !/^\s/.test(after) ? ' ' : '';
    return `${before}${left}${dictated}${right}${after}`;
}

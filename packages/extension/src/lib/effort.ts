import { effortFor, hasThinkingSwitch, modelEfforts } from '@datalabrotterdam/nova-ai-browser-protocol';
import type { ChatMode } from './settings';

type Model = Parameters<typeof effortFor>[0];

/**
 * The levels to advise, best first. In the browser Nova takes many small steps (click, read,
 * type), each a request of its own: more thinking makes every one slower and costlier, while the
 * steps themselves rarely need it. A plain chat answers once, so a bit more thinking pays off.
 */
const ADVISED: Record<ChatMode, string[]> = {
    browser: ['low', 'minimal', 'medium'],
    chat: ['medium', 'low']
};

/** The thinking level advised for this model and mode; undefined for a model without levels. */
export function recommendedEffort(model: Model, mode: ChatMode): string | undefined {
    // On or off only: the model's own default.
    if (hasThinkingSwitch(model)) return undefined;
    const levels = modelEfforts(model);
    return ADVISED[mode].find((level) => levels.includes(level));
}

/**
 * The `reasoning_effort` to send: the user's own choice when the model has it, else the advised
 * level (`chosen` is empty until the user picks one), else the model's default (`effortFor`).
 */
export function effortToSend(model: Model, chosen: string, mode: ChatMode): string | undefined {
    const own = chosen && modelEfforts(model).includes(chosen) ? chosen : undefined;
    return effortFor(model, own ?? recommendedEffort(model, mode));
}

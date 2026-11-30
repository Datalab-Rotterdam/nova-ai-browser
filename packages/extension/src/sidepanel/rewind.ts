import type { ChatMessage } from '@datalabrotterdam/nova-sdk';
import { STEERING_PREFIX } from './agent/loop';
import { promptContent, promptText } from './attachments';
import type { ChatItem } from './chat.svelte';

/**
 * The model's conversation up to (not including) the user's prompt that `items` ends before:
 * the prompt that is edited. Found by counting the user's own prompts (not steering); when the
 * conversation was summarized in the meantime and the prompt is gone, it is rebuilt from what the
 * chat shows (the user's messages and Nova's answers).
 */
export function rewindHistory(history: readonly ChatMessage[], before: readonly ChatItem[], prompt: string): ChatMessage[] {
    const ordinal = before.filter((item) => item.kind === 'user' && !item.steered).length;
    const prompts = history.flatMap((message, index) => {
        const said = message.role === 'user' ? promptText(message.content) : undefined;
        return said !== undefined && !said.startsWith(STEERING_PREFIX) ? [index] : [];
    });
    const at = prompts[ordinal];
    if (at !== undefined && promptText(history[at].content) === prompt) return history.slice(0, at);
    return before.flatMap((item): ChatMessage[] =>
        item.kind === 'user' ? [{ role: 'user', content: promptContent(item.text, item.attachments) }]
            : item.kind === 'assistant' && item.text.trim() ? [{ role: 'assistant', content: item.text }]
                : []);
}

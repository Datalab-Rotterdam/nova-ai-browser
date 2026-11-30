import type { ChatMessage } from '@datalabrotterdam/nova-sdk';
import { describe, expect, it } from 'vitest';
import { STEERING_PREFIX } from '../src/sidepanel/agent/loop';
import type { ChatItem } from '../src/sidepanel/chat.svelte';
import { rewindHistory } from '../src/sidepanel/rewind';

const user = (id: number, text: string, steered = false): ChatItem => ({ kind: 'user', id, text, ...(steered ? { steered } : {}) });
const answer = (id: number, text: string): ChatItem => ({ kind: 'assistant', id, text });

const history: ChatMessage[] = [
    { role: 'user', content: 'Open example.com' },
    { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'navigate', arguments: '{}' } }] },
    { role: 'tool', tool_call_id: 'c1', content: 'Loaded' },
    { role: 'user', content: `${STEERING_PREFIX}and read the title` },
    { role: 'assistant', content: 'The title is Example.' },
    { role: 'user', content: 'Thanks, now summarize it' },
    { role: 'assistant', content: 'It is a placeholder page.' }
];

describe('rewindHistory', () => {
    it('cuts the conversation right before the edited prompt, skipping steering', () => {
        const before = [user(1, 'Open example.com'), user(3, 'and read the title', true), answer(4, 'The title is Example.')];
        expect(rewindHistory(history, before, 'Thanks, now summarize it')).toEqual(history.slice(0, 5));
    });

    it('cuts everything when the first prompt is edited', () => {
        expect(rewindHistory(history, [], 'Open example.com')).toEqual([]);
    });

    it('rebuilds from the chat when the prompt is gone, e.g. after a summary', () => {
        const summarized: ChatMessage[] = [{ role: 'user', content: 'Summary of the conversation so far' }, { role: 'assistant', content: 'OK' }];
        const before = [user(1, 'Open example.com'), answer(2, 'Done.')];
        expect(rewindHistory(summarized, before, 'Thanks, now summarize it')).toEqual([
            { role: 'user', content: 'Open example.com' },
            { role: 'assistant', content: 'Done.' }
        ]);
    });
});

import { describe, expect, it } from 'vitest';
import { hasAttachments, promptContent, promptText, type Attachment } from '../src/sidepanel/attachments';
import { rewindHistory } from '../src/sidepanel/rewind';

const doc: Attachment = { kind: 'document', id: 'd1', name: 'notes "v2".md', text: 'Buy tulips.' };
const photo: Attachment = { kind: 'image', id: 'p1', name: 'garden.jpg', url: 'data:image/jpeg;base64,AAAA' };

describe('attachments in the prompt', () => {
    it('stays plain text without attachments', () => {
        expect(promptContent('Hello')).toBe('Hello');
    });

    it('puts documents first, each image after its name, then the words', () => {
        const parts = promptContent('What is this?', [doc, photo]) as { type: string; text?: string }[];
        expect(parts.map((part) => part.type)).toEqual(['text', 'text', 'image_url', 'text']);
        expect(parts[0].text).toBe('<document name="notes &quot;v2&quot;.md">\nBuy tulips.\n</document>');
        expect(parts[1].text).toBe('<image name="garden.jpg">');
        expect(parts[3].text).toBe('What is this?');
    });

    it('knows a prompt with attachments again, also one without words', () => {
        expect(promptText(promptContent('What is this?', [photo]))).toBe('What is this?');
        expect(promptText(promptContent('', [photo]))).toBe('');
        // Tool results with a screenshot are not a prompt.
        const screenshot = [{ type: 'text', text: 'Clicked.' }, { type: 'image_url', image_url: { url: 'data:' } }];
        expect(hasAttachments(screenshot)).toBe(false);
        expect(promptText(screenshot)).toBeUndefined();
    });

    it('rewinds to before an edited prompt that had attachments', () => {
        const history = [
            { role: 'user', content: promptContent('Read this', [doc]) },
            { role: 'assistant', content: 'Done.' },
            { role: 'user', content: 'And now?' }
        ];
        const before = [
            { kind: 'user' as const, id: 1, text: 'Read this', attachments: [doc] },
            { kind: 'assistant' as const, id: 2, text: 'Done.' }
        ];
        expect(rewindHistory(history, [], 'Read this')).toEqual([]);
        expect(rewindHistory(history, before, 'And now?')).toEqual(history.slice(0, 2));
    });
});

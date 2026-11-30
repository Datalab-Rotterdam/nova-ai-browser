import { describe, expect, it } from 'vitest';
import { TOOL_DEFINITIONS } from '@datalabrotterdam/nova-ai-browser-protocol';
import type { Attachment } from '../src/sidepanel/attachments';
import { attachmentFiles, panelUploadTool } from '../src/sidepanel/agent/upload';

const photo: Attachment = { kind: 'image', id: 'gone', name: 'shirt.png', url: 'data:image/png;base64,iVBORw==' };
const doc: Attachment = { kind: 'document', id: 'gone-too', name: 'cijfers.xlsx', text: 'Naam,Cijfer' };

describe('uploading what the user added', () => {
    it('offers attachments next to paths in the panel', () => {
        const tool = panelUploadTool(TOOL_DEFINITIONS.find((definition) => definition.name === 'upload_file')!);
        const schema = tool.inputSchema as { properties: Record<string, unknown>; required: string[] };
        expect(schema.properties.attachments).toBeDefined();
        expect(schema.required).not.toContain('paths');
    });

    it('turns an image name into its bytes, also after the panel reopened', async () => {
        expect(await attachmentFiles(['shirt.png'], [photo])).toEqual([{ name: 'shirt.png', type: 'image/png', data: 'iVBORw==' }]);
    });

    it('says which names exist, and when a document has to be added again', async () => {
        await expect(attachmentFiles(['jas.png'], [photo, doc])).rejects.toThrow('Added: shirt.png, cijfers.xlsx.');
        await expect(attachmentFiles(['cijfers.xlsx'], [photo, doc])).rejects.toThrow('no longer available');
    });
});

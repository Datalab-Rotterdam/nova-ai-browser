/**
 * upload_file in the side panel: besides paths on the computer, Nova can upload the photos and
 * files the user added to this chat, by name (e.g. a photo of a shirt to a "search by image"
 * field). The panel turns the names into the files' bytes; the service worker puts them in the
 * file input. The user still confirms every upload.
 */
import type { ToolDefinition, UploadedFile } from '@datalabrotterdam/nova-ai-browser-protocol';
import { originalFile, type Attachment } from '../attachments';

export const UPLOAD_FILE = 'upload_file';

/** The panel's version of upload_file: `attachments` next to `paths`, neither required alone. */
export function panelUploadTool(tool: ToolDefinition): ToolDefinition {
    const schema = tool.inputSchema as { properties: Record<string, unknown>; required?: string[] };
    return {
        ...tool,
        description: 'Attach files to a file input (e.g. a photo to a "search by image" field, a CV in a job form). '
            + 'For files the user added to this chat, give their names in `attachments`; use `paths` only for files on the computer the user named by path. '
            + 'The user is always asked to confirm first. `ref` is the <input type=file>, its label, or an element that contains it (hidden inputs are fine).',
        inputSchema: {
            ...schema,
            properties: {
                ...schema.properties,
                attachments: { type: 'array', items: { type: 'string' }, description: 'Names of images or files the user added to this chat, exactly as in <image name="…"> or <document name="…">.' }
            },
            required: (schema.required ?? []).filter((name) => name !== 'paths')
        }
    };
}

const base64 = async (blob: Blob) => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
    return btoa(binary);
};

/** A data URL as a blob, for an image whose file the panel no longer has (a restored chat). */
const dataUrlBlob = async (url: string) => (await fetch(url)).blob();

/**
 * The files for an upload_file call with `attachments`, from the chat's attachments (the most
 * recent one wins when names repeat). Throws a message the model can act on.
 */
export async function attachmentFiles(names: unknown, attachments: readonly Attachment[]): Promise<UploadedFile[]> {
    const wanted = (Array.isArray(names) ? names : typeof names === 'string' ? [names] : [])
        .filter((name): name is string => typeof name === 'string' && !!name.trim());
    if (!wanted.length) throw new Error('`attachments` needs the names of files the user added to this chat.');
    const files: UploadedFile[] = [];
    for (const name of new Set(wanted)) {
        const attachment = [...attachments].reverse().find((candidate) => candidate.name === name.trim());
        if (!attachment) {
            const known = attachments.map((candidate) => candidate.name);
            throw new Error(`No file named "${name}" was added to this chat.${known.length ? ` Added: ${known.join(', ')}.` : ''}`);
        }
        const original = originalFile(attachment);
        const blob = original ?? (attachment.kind === 'image' ? await dataUrlBlob(attachment.url) : undefined);
        if (!blob) throw new Error(`The file ${name} is no longer available (the chat was reopened). Ask the user to add it again.`);
        files.push({ name: attachment.name, type: blob.type || 'application/octet-stream', data: await base64(blob) });
    }
    return files;
}

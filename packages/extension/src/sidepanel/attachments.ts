// Photos and documents the user adds to a message, as Nova AI Desktop's composer takes them:
// images go to the model as images, documents as their text (`<document name="…">`, as Desktop).
import { t } from '../lib/i18n/core';

export type Attachment =
    /** `url`: a data URL. */
    | { kind: 'image'; id: string; name: string; url: string }
    /** `truncated`: the text was cut to `MAXIMUM_DOCUMENT_CHARACTERS`. */
    | { kind: 'document'; id: string; name: string; text: string; truncated?: boolean };

export const MAXIMUM_IMAGES = 4;
export const MAXIMUM_DOCUMENTS = 5;
const MAXIMUM_FILE_BYTES = 20 * 1024 * 1024;
/** About 30k tokens: room for several documents and the conversation in a usual context window. */
export const MAXIMUM_DOCUMENT_CHARACTERS = 120_000;
/** Larger photos are scaled down: the model sees no more detail, and the chat stays small. */
const MAXIMUM_IMAGE_SIDE = 2048;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const TEXT_EXTENSIONS = ['.txt', '.md', '.markdown', '.csv', '.tsv', '.json', '.xml', '.html', '.htm', '.log', '.yaml', '.yml', '.ini', '.rtf'];

const OFFICE_EXTENSIONS = ['.pdf', '.docx', '.xlsx', '.xlsm', '.pptx'];

/** What the file pickers offer: "Add images" and "Add files". */
export const IMAGE_ACCEPT = IMAGE_TYPES.join(',');
export const DOCUMENT_ACCEPT = [...OFFICE_EXTENSIONS, ...TEXT_EXTENSIONS, 'text/*'].join(',');

/**
 * The files as the user added them, by attachment id, so Nova can upload one to a site
 * (`upload_file` with `attachments`). Kept only while the panel is open: saved chats hold the
 * text and images, not the files.
 */
const originals = new Map<string, File>();

/** The file the user added for this attachment, while the panel has it. */
export const originalFile = (attachment: Attachment): File | undefined => originals.get(attachment.id);

const extension = (name: string) => {
    const dot = name.lastIndexOf('.');
    return dot < 0 ? '' : name.slice(dot).toLowerCase();
};

/** The Bootstrap icon of a document by its name. */
export function fileIcon(name: string): 'file-earmark-pdf' | 'file-earmark-word' | 'file-earmark-excel' | 'file-earmark-ppt' | 'file-earmark-text' {
    const type = extension(name);
    if (type === '.pdf') return 'file-earmark-pdf';
    if (type === '.docx') return 'file-earmark-word';
    if (type === '.xlsx' || type === '.xlsm' || type === '.csv' || type === '.tsv') return 'file-earmark-excel';
    if (type === '.pptx') return 'file-earmark-ppt';
    return 'file-earmark-text';
}

export const isImageFile = (file: File) => IMAGE_TYPES.includes(file.type);

/** Whether this is a file Nova can read as a document. */
export const isDocumentFile = (file: File) =>
    [...OFFICE_EXTENSIONS, ...TEXT_EXTENSIONS].includes(extension(file.name)) || file.type.startsWith('text/');

/** Reads a file the user added; throws with a message for the user when it cannot be used. */
export async function readAttachment(file: File): Promise<Attachment> {
    if (file.size > MAXIMUM_FILE_BYTES) throw new Error(t.panel.attach.tooLarge(file.name));
    const id = crypto.randomUUID();
    if (isImageFile(file)) {
        const attachment: Attachment = { kind: 'image', id, name: file.name || 'image', url: await imageUrl(file) };
        originals.set(id, file);
        return attachment;
    }
    if (!isDocumentFile(file)) throw new Error(t.panel.attach.unsupported(file.name));
    let text: string;
    try {
        text = await documentText(file);
    } catch {
        throw new Error(t.panel.attach.unreadable(file.name));
    }
    text = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!text) throw new Error(t.panel.attach.noText(file.name));
    const truncated = text.length > MAXIMUM_DOCUMENT_CHARACTERS;
    originals.set(id, file);
    return {
        kind: 'document',
        id,
        name: file.name,
        text: truncated ? text.slice(0, MAXIMUM_DOCUMENT_CHARACTERS) : text,
        ...(truncated ? { truncated } : {})
    };
}

async function documentText(file: File): Promise<string> {
    const type = extension(file.name);
    if (type === '.pdf') return pdfText(await file.arrayBuffer());
    if (type === '.docx') {
        // Loaded only when a Word file is added, so the panel itself stays light.
        const mammoth = await import('mammoth');
        return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
    }
    if (type === '.xlsx' || type === '.xlsm') return (await import('./office')).spreadsheetText(await file.arrayBuffer());
    if (type === '.pptx') return (await import('./office')).presentationText(await file.arrayBuffer());
    return file.text();
}

async function pdfText(data: ArrayBuffer): Promise<string> {
    const [pdfjs, worker] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    ]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const task = pdfjs.getDocument({ data, verbosity: 0 });
    try {
        const document = await task.promise;
        const pages: string[] = [];
        for (let number = 1; number <= document.numPages; number++) {
            const content = await (await document.getPage(number)).getTextContent();
            let page = '';
            for (const item of content.items) {
                if (!('str' in item)) continue;
                page += item.str + (item.hasEOL ? '\n' : '');
            }
            pages.push(page.trim());
            if (pages.join('\n\n').length > MAXIMUM_DOCUMENT_CHARACTERS) break;
        }
        return pages.filter(Boolean).join('\n\n');
    } finally {
        void task.destroy();
    }
}

/** The image as a data URL, scaled down (as JPEG) when it is larger than the model needs. */
async function imageUrl(file: File): Promise<string> {
    let bitmap: ImageBitmap | undefined;
    try {
        bitmap = await createImageBitmap(file);
    } catch {
        throw new Error(t.panel.attach.unreadable(file.name));
    }
    try {
        const scale = Math.min(1, MAXIMUM_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
        if (scale === 1 && file.size <= 4 * 1024 * 1024) return await dataUrl(file);
        const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
        const context = canvas.getContext('2d');
        if (!context) return await dataUrl(file);
        // JPEG has no transparency: put it on white, as it would show on a page.
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return await dataUrl(await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 }));
    } finally {
        bitmap.close();
    }
}

const dataUrl = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });

type Part = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };

const escapeAttribute = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Marks the parts of a prompt that came with it, so a prompt with attachments is known again later. */
const DOCUMENT_OPEN = '<document name="';
const IMAGE_OPEN = '<image name="';
/** For the model, in place of words when the user sent only attachments. */
const ONLY_ATTACHMENTS = '[The user sent only the attachments above.]';

/**
 * The user's message as the model gets it: plain text without attachments; with them, the
 * documents first (as Nova AI Desktop), then each image after its name, then the user's words.
 */
export function promptContent(text: string, attachments: readonly Attachment[] = []): string | Part[] {
    if (!attachments.length) return text;
    const parts: Part[] = [];
    for (const attachment of attachments) {
        if (attachment.kind === 'document') {
            parts.push({
                type: 'text',
                text: `${DOCUMENT_OPEN}${escapeAttribute(attachment.name)}">\n${attachment.text}${attachment.truncated ? '\n[… the rest of this document was cut off …]' : ''}\n</document>`
            });
        } else {
            parts.push({ type: 'text', text: `${IMAGE_OPEN}${escapeAttribute(attachment.name)}">` }, { type: 'image_url', image_url: { url: attachment.url } });
        }
    }
    parts.push({ type: 'text', text: text || ONLY_ATTACHMENTS });
    return parts;
}

/** Whether a user message of the model's history is a prompt with attachments (not tool results). */
export function hasAttachments(content: unknown): boolean {
    return Array.isArray(content) && (content as Part[]).some((part) =>
        part.type === 'text' && (part.text.startsWith(DOCUMENT_OPEN) || part.text.startsWith(IMAGE_OPEN)));
}

/** The user's own words of a prompt in the model's history, with or without attachments. */
export function promptText(content: unknown): string | undefined {
    if (typeof content === 'string') return content;
    if (!hasAttachments(content)) return undefined;
    const last = (content as Part[]).at(-1);
    if (last?.type !== 'text') return undefined;
    return last.text === ONLY_ATTACHMENTS ? '' : last.text;
}

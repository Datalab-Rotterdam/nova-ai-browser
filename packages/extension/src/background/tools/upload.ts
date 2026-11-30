/**
 * upload_file: attaches files to a file input, after the user confirmed the exact files. Local
 * paths go through CDP (`DOM.setFileInputFiles`); files the user added to the side panel chat
 * come as bytes (`files`, from the panel only) and are put in the input as a DataTransfer, with
 * the input and change events a real pick fires. The content script marks the input with a
 * one-off token; the page's main world looks it up (through shadow roots and same-origin iframes).
 */
import { textResult, type FileInputInfo, type ToolResult, type UploadedFile } from '@datalabrotterdam/nova-ai-browser-protocol';
import { send } from '../cdp';
import { overlay, pageRequest } from '../content';
import { ensureUploadAllowed } from '../permissions';
import { parsePaths } from './checks';
import type { ToolContext } from './context';

interface RemoteObject {
    objectId?: string;
    value?: unknown;
    subtype?: string;
}

const findInput = (token: string) => `(() => {
    const selector = '[data-nova-upload="${token}"]';
    const search = (root) => {
        const hit = root.querySelector(selector);
        if (hit) return hit;
        for (const element of root.querySelectorAll('*')) {
            if (element.shadowRoot) {
                const inner = search(element.shadowRoot);
                if (inner) return inner;
            }
            if (element.tagName === 'IFRAME') {
                try {
                    const doc = element.contentDocument;
                    const inner = doc && search(doc);
                    if (inner) return inner;
                } catch {}
            }
        }
        return null;
    };
    return search(document);
})()`;

export async function uploadFile(ctx: ToolContext, args: Record<string, unknown>): Promise<ToolResult> {
    if (typeof args.ref !== 'string') throw new Error('upload_file needs `ref` of the file input.');
    // Only the side panel hands over file contents: it reads them from what the user added.
    const files = ctx.caller === 'sidepanel' ? parseFiles(args.files) : [];
    const paths = files.length && args.paths === undefined ? [] : parsePaths(args.paths);
    const count = files.length + paths.length;

    const token = crypto.randomUUID();
    const input = await pageRequest<FileInputInfo>(ctx.tabId, { type: 'page/file-input', ref: args.ref, token });
    if (count > 1 && !input.multiple) {
        throw new Error(`${input.description} takes one file; ${count} were given.`);
    }
    if (files.length && paths.length) throw new Error('Give either `attachments` or `paths`, not both.');

    await overlay(ctx.tabId, { type: 'overlay/label', label: 'Waiting for your OK to upload' });
    await ensureUploadAllowed(ctx.tab.url ?? '', files.length ? files.map((file) => file.name) : paths, ctx.caller, ctx.client);
    await overlay(ctx.tabId, { type: 'overlay/label', label: 'Uploading' });

    const { result } = await send<{ result: RemoteObject }>(ctx.tabId, 'Runtime.evaluate', { expression: findInput(token) });
    if (!result.objectId || result.subtype === 'null') {
        throw new Error('The file input disappeared before the upload. Find it again and retry.');
    }
    try {
        if (!files.length) await send(ctx.tabId, 'DOM.setFileInputFiles', { objectId: result.objectId, files: paths });
        const { result: attached } = await send<{ result: RemoteObject }>(ctx.tabId, 'Runtime.callFunctionOn', {
            objectId: result.objectId,
            functionDeclaration: files.length ? SET_FILES : READ_FILES,
            arguments: files.length ? [{ value: files }] : [],
            returnByValue: true
        });
        const done = (attached.value ?? []) as Array<{ name: string; size: number }>;
        const empty = done.filter((file) => file.size === 0).map((file) => file.name);
        return textResult([
            `Attached to ${input.description}: ${done.map((file) => `${file.name} (${formatSize(file.size)})`).join(', ') || paths.join(', ')}.`,
            ...(empty.length ? [`Warning: ${empty.join(', ')} ${empty.length === 1 ? 'is' : 'are'} empty; the path may be wrong.`] : []),
            ...(input.accept ? [`The input accepts: ${input.accept}.`] : []),
            'Check the page for a preview or an error before you submit.'
        ].join('\n'));
    } finally {
        void send(ctx.tabId, 'Runtime.releaseObject', { objectId: result.objectId }).catch(() => undefined);
    }
}

const READ_FILES = 'function () { this.removeAttribute("data-nova-upload"); return Array.from(this.files || [], (file) => ({ name: file.name, size: file.size })); }';

/** Puts the files in the input as a pick by the user would, then reads them back. */
const SET_FILES = `function (files) {
    const transfer = new DataTransfer();
    for (const file of files) {
        const binary = atob(file.data);
        const bytes = new Uint8Array(binary.length);
        for (let at = 0; at < binary.length; at++) bytes[at] = binary.charCodeAt(at);
        transfer.items.add(new File([bytes], file.name, { type: file.type }));
    }
    this.files = transfer.files;
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
    this.removeAttribute('data-nova-upload');
    return Array.from(this.files || [], (file) => ({ name: file.name, size: file.size }));
}`;

const MAXIMUM_FILES = 10;

/** The panel's files, checked. */
function parseFiles(value: unknown): UploadedFile[] {
    if (value === undefined) return [];
    const files = (Array.isArray(value) ? value : []).filter((file): file is UploadedFile =>
        !!file && typeof file === 'object' && typeof file.name === 'string' && typeof file.type === 'string' && typeof file.data === 'string');
    if (!files.length) throw new Error('upload_file got no usable files.');
    if (files.length > MAXIMUM_FILES) throw new Error(`At most ${MAXIMUM_FILES} files per upload.`);
    return files;
}

function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

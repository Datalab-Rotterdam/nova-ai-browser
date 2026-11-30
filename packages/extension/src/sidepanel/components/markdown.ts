// Model markdown to safe HTML. Code blocks look like Nova AI Desktop's (client-lib's Markdown):
// a header with the language, the line count and a copy button.
import DOMPurify from 'dompurify';
import { Marked, type Tokens } from 'marked';
import { t } from '../../lib/i18n/core';

const escapeHtml = (value: string) =>
    value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

const marked = new Marked({
    gfm: true,
    breaks: false,
    renderer: {
        code({ text, lang }: Tokens.Code) {
            const language = lang?.trim().split(/\s+/)[0]?.toLowerCase() || 'text';
            const lines = text ? text.replace(/\n$/, '').split('\n').length : 0;
            // The copy control is a span with a button role: the sanitizer drops real buttons.
            return `<div class="markdown-codeblock"><div class="markdown-codeblock-header">`
                + `<span class="markdown-codeblock-language">${escapeHtml(language)}</span>`
                + `<span class="markdown-codeblock-lines">${escapeHtml(t.panel.markdown.lines(lines))}</span>`
                + `<span class="markdown-codeblock-copy" role="button" tabindex="0" aria-label="${escapeHtml(t.panel.markdown.copyCode)}"><i class="bi bi-copy" aria-hidden="true"></i><span>${escapeHtml(t.common.copy)}</span></span>`
                + `</div><pre><code>${escapeHtml(text)}</code></pre></div>`;
        }
    }
});

/** Renders model markdown to sanitized HTML. Raw HTML from the model is escaped, not rendered. */
export function renderMarkdown(text: string): string {
    // A wide table scrolls in its own box instead of widening the panel.
    const html = marked.parse(escapeRawHtml(text), { async: false })
        .replaceAll('<table>', '<div class="markdown-table-scroll"><table>')
        .replaceAll('</table>', '</table></div>');
    return DOMPurify.sanitize(html, {
        USE_PROFILES: { html: true },
        // No images: a page Nova reads could make it write an image URL that leaks data when it loads.
        FORBID_TAGS: ['style', 'img', 'form', 'input', 'button', 'iframe'],
        FORBID_ATTR: ['style']
    });
}

/** Escapes `<` outside code so model output cannot inject markup; code spans and fences are left to marked. */
function escapeRawHtml(text: string): string {
    return text
        .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g)
        .map((segment, index) => (index % 2 === 1 ? segment : segment.replace(/</g, '&lt;')))
        .join('');
}

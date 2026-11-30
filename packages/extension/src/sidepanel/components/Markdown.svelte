<script lang="ts">
    /**
     * Markdown as Nova AI Desktop shows it (client-lib's Markdown): while it is written, what the
     * last line opened is closed so it shows as it will end up, and only what changed is updated
     * in the page, so text streams in without flicker.
     */
    import { readyToRender } from '$lib/client-lib/helpers/streaming-markdown';
    import { t } from '$lib/i18n/index.svelte';
    import { renderMarkdown } from './markdown';

    let { value, streaming = false }: { value: string; streaming?: boolean } = $props();

    let root: HTMLDivElement | undefined = $state();

    /** A code fence that is still open at the end, to close while it is written. */
    function openFence(text: string): string | null {
        let open: string | null = null;
        for (const line of text.split('\n')) {
            const fence = /^\s*(```|~~~)/.exec(line)?.[1];
            if (!fence) continue;
            if (open === fence) open = null;
            else if (!open) open = fence;
        }
        return open;
    }

    function render(text: string): string {
        if (!streaming) return renderMarkdown(text);
        const normalized = text.replace(/\r\n/g, '\n');
        const fence = openFence(normalized);
        return renderMarkdown(fence ? `${normalized}\n${fence}` : readyToRender(normalized));
    }

    /** Makes `from`'s children match `to`'s, touching only what differs (from client-lib's Markdown). */
    function morph(from: Node, to: Node) {
        const next = Array.from(to.childNodes);
        next.forEach((node, index) => {
            const current = from.childNodes[index];
            if (!current) from.appendChild(node);
            else if (current.nodeName !== node.nodeName) from.replaceChild(node, current);
            else if (current instanceof Element && node instanceof Element) {
                for (const { name, value: attribute } of node.attributes) {
                    if (current.getAttribute(name) !== attribute) current.setAttribute(name, attribute);
                }
                morph(current, node);
            } else if (current.nodeValue !== node.nodeValue) current.nodeValue = node.nodeValue;
        });
        while (from.childNodes.length > next.length) from.lastChild?.remove();
    }

    // Parsed at most once a frame while text streams in.
    let frame = 0;
    $effect(() => {
        const text = value;
        const node = root;
        if (!node) return;
        const apply = () => {
            const template = document.createElement('template');
            template.innerHTML = render(text);
            morph(node, template.content);
        };
        if (!streaming) {
            apply();
            return;
        }
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(apply);
        return () => cancelAnimationFrame(frame);
    });

    async function copy(control: HTMLElement) {
        const code = control.closest('.markdown-codeblock')?.querySelector('pre > code')?.textContent ?? '';
        const label = control.querySelector('span');
        try {
            await navigator.clipboard.writeText(code);
            if (label) label.textContent = t.common.copied;
        } catch {
            if (label) label.textContent = t.common.copyFailed;
        }
        setTimeout(() => label && (label.textContent = t.common.copy), 1200);
    }

    /** Copy buttons copy their code; links open in a new tab instead of replacing the panel. */
    function onclick(event: MouseEvent) {
        const target = event.target as Element | null;
        const control = target?.closest<HTMLElement>('.markdown-codeblock-copy');
        if (control) {
            void copy(control);
            return;
        }
        const anchor = target?.closest('a[href]');
        if (!anchor) return;
        event.preventDefault();
        const href = anchor.getAttribute('href') ?? '';
        if (/^(https?|mailto):/i.test(href)) window.open(href, '_blank', 'noopener');
    }

    function onkeydown(event: KeyboardEvent) {
        const control = (event.target as Element | null)?.closest<HTMLElement>('.markdown-codeblock-copy');
        if (control && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            void copy(control);
        }
    }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="markdown" bind:this={root} {onclick} {onkeydown}></div>

<style lang="scss">
  .markdown {
    min-width: 0;
    color: var(--color-text-secondary);
    font-size: 0.95rem;
    line-height: 1.55;
    overflow-wrap: anywhere;
    overflow-x: clip;

    :global(> :first-child) {
      margin-top: 0;
    }

    :global(> :last-child) {
      margin-bottom: 0;
    }

    :global(p),
    :global(ul),
    :global(ol),
    :global(blockquote),
    :global(.markdown-codeblock),
    :global(.markdown-table-scroll) {
      margin: 0 0 0.75rem;
    }

    :global(ul),
    :global(ol) {
      padding-left: 1.4rem;
    }

    :global(li + li) {
      margin-top: 0.2rem;
    }

    :global(h1),
    :global(h2),
    :global(h3),
    :global(h4) {
      margin: 1rem 0 0.5rem;
      color: var(--color-text-primary);
      font-weight: 600;
      line-height: 1.3;
    }

    :global(h1) {
      font-size: 1.25rem;
    }

    :global(h2) {
      font-size: 1.1rem;
    }

    :global(h3),
    :global(h4) {
      font-size: 1rem;
    }

    :global(strong) {
      color: var(--color-text-primary);
      font-weight: 600;
    }

    :global(a) {
      color: var(--color-primary);
    }

    :global(hr) {
      margin: 1rem 0;
      border: 0;
      border-top: 1px solid var(--color-border-primary);
    }

    :global(code) {
      padding: 0.15rem 0.35rem;
      border-radius: 0.4rem;
      background: color-mix(in srgb, var(--color-background-tertiary) 65%, transparent);
      color: var(--color-text-primary);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.85em;
    }

    :global(blockquote) {
      padding: 0.1rem 0 0.1rem 0.85rem;
      border-left: 3px solid var(--color-border-primary);
      color: var(--color-text-muted);
    }

    :global(.markdown-table-scroll) {
      max-width: 100%;
      overflow-x: auto;
      border: 1px solid var(--color-border-primary);
      border-radius: 0.75rem;
    }

    :global(table) {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.88rem;
    }

    :global(th),
    :global(td) {
      padding: 0.4rem 0.65rem;
      border-bottom: 1px solid var(--color-border-primary);
      text-align: left;
    }

    :global(th) {
      background: color-mix(in srgb, var(--color-background-tertiary) 74%, transparent);
      color: var(--color-text-primary);
      font-weight: 600;
    }

    :global(tr:last-child td) {
      border-bottom: 0;
    }

    :global(.markdown-codeblock) {
      overflow: hidden;
      border: 1px solid var(--color-border-primary);
      border-radius: 0.75rem;
      background: color-mix(in srgb, var(--color-background-tertiary) 74%, transparent);
    }

    :global(.markdown-codeblock-header) {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.35rem 0.4rem 0.35rem 0.9rem;
      border-bottom: 1px solid var(--color-border-primary);
      color: var(--color-text-muted);
      font-size: 0.75rem;
    }

    :global(.markdown-codeblock-language) {
      color: var(--color-text-secondary);
      font-weight: 500;
    }

    :global(.markdown-codeblock-copy) {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      margin-left: auto;
      padding: 0.2rem 0.5rem;
      border-radius: 0.4rem;
      cursor: pointer;
    }

    :global(.markdown-codeblock-copy:hover),
    :global(.markdown-codeblock-copy:focus-visible) {
      background: color-mix(in srgb, var(--color-text-primary) 7%, transparent);
      color: var(--color-text-primary);
    }

    :global(pre) {
      margin: 0;
      padding: 0.8rem 0.9rem;
      overflow-x: auto;
    }

    :global(pre code) {
      padding: 0;
      border-radius: 0;
      background: transparent;
      font-size: 0.8rem;
      line-height: 1.5;
      white-space: pre;
    }
  }
</style>

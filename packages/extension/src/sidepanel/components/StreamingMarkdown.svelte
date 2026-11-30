<script lang="ts">
    /**
     * Markdown that flows in evenly while it is written, however unevenly its chunks arrive, and
     * shows at once when it is not being written. Same as client-lib's StreamingMarkdown in Nova
     * AI Desktop, with the extension's own (stricter) Markdown. Past `flowsFromTheStart`
     * characters it is a text already under way, such as a chat reopened during an answer: that
     * shows what is there instead of starting over.
     */
    import { untrack } from 'svelte';
    import { commonPrefixLength, pastLinkTarget, revealed } from '$lib/client-lib/helpers/streaming-markdown';
    import Markdown from './Markdown.svelte';

    const flowsFromTheStart = 200;

    let { value = '', streaming = false }: { value?: string; streaming?: boolean } = $props();

    const start = untrack(() => (streaming && value.length < flowsFromTheStart ? 0 : null));
    let shown = $state(untrack(() => (start === null ? value : '')));
    let flowed = untrack(() => shown.length);
    let flowing = start !== null;
    let lastFrame = 0;

    $effect(() => {
        const target = value;
        if (streaming) flowing = true;
        if (!flowing || matchMedia('(prefers-reduced-motion: reduce)').matches) {
            shown = target;
            flowed = target.length;
            return;
        }
        // Usually all of it; an earlier part can change, so start again from what still matches.
        flowed = Math.min(flowed, commonPrefixLength(untrack(() => shown), target));
        lastFrame = performance.now();
        let frame = requestAnimationFrame(function step(now) {
            // At most a moment's worth: a hidden panel draws no frames.
            const next = revealed(flowed, target.length, Math.min(now - lastFrame, 100));
            flowed = pastLinkTarget(target, next);
            lastFrame = now;
            shown = target.slice(0, Math.floor(flowed));
            if (shown.length < target.length) frame = requestAnimationFrame(step);
            else if (!streaming) flowing = false;
        });
        return () => cancelAnimationFrame(frame);
    });
</script>

<Markdown value={shown} streaming={streaming || shown !== value} />

<script lang="ts">
    // Nova AI Desktop's DictationWave: a small scrolling waveform of the last moments of speech.
    import { untrack } from 'svelte';

    /** `level` is 0–1. */
    let { level }: { level: number } = $props();

    const count = 14;
    let levels = $state<number[]>(Array(count).fill(0));

    $effect(() => {
        const next = Math.sqrt(level);
        // Reading `levels` here would make the effect depend on what it writes: an endless loop.
        levels = [...untrack(() => levels).slice(1), next];
    });
</script>

<span class="wave" aria-hidden="true">
    {#each levels as value, index (index)}
        <span style:height="{Math.max(12, value * 100)}%"></span>
    {/each}
</span>

<style>
    .wave {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        height: 1.1rem;
    }

    .wave span {
        width: 2px;
        border-radius: 1px;
        background: var(--color-danger);
        transition: height 70ms linear;
    }

    @media (prefers-reduced-motion: reduce) {
        .wave span {
            transition: none;
        }
    }
</style>

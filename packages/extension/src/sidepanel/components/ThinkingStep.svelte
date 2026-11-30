<script lang="ts">
    /** The model's thinking as one compact line that expands, as in Nova AI Desktop. */
    import Icon from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';
    import { thoughtFor } from '../steps';
    import StreamingMarkdown from './StreamingMarkdown.svelte';

    interface Props {
        text: string;
        durationMs?: number;
        /** The model is still thinking. */
        running: boolean;
    }

    let { text, durationMs, running }: Props = $props();

    let expanded = $state(false);
    const thinking = $derived(running && durationMs === undefined);
</script>

<div class="step">
    <button class="summary" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
        <Icon icon="lightbulb" />
        <span class="label" class:nova-working={thinking}>{thinking ? t.steps.thinking : thoughtFor(durationMs ?? null)}</span>
        <span class="chevron"><Icon icon={expanded ? 'chevron-up' : 'chevron-down'} /></span>
    </button>
    {#if expanded}
        <div class="body">
            <StreamingMarkdown value={text.trim()} streaming={thinking} />
        </div>
    {/if}
</div>

<style lang="scss">
  .step {
    min-width: 0;
  }

  .summary {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    max-width: 100%;
    padding: 0.15rem 0;
    border: 0;
    background: none;
    color: var(--color-text-muted);
    font: inherit;
    font-size: 0.82rem;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      color: var(--color-text-primary);
    }
  }

  .chevron {
    display: grid;
    font-size: 0.7rem;
    opacity: 0;
  }

  .summary:hover .chevron,
  .summary:focus-visible .chevron,
  .summary[aria-expanded='true'] .chevron {
    opacity: 1;
  }

  .body {
    max-height: 18rem;
    margin: 0.25rem 0 0.5rem 0.4rem;
    padding: 0.1rem 0 0.1rem 0.85rem;
    overflow-y: auto;
    border-left: 2px solid var(--color-border-primary);
    overscroll-behavior: contain;

    :global(.markdown) {
      color: var(--color-text-muted);
      font-size: 0.82rem;
    }
  }
</style>

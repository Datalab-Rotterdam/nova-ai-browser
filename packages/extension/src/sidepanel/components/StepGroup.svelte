<script lang="ts">
    /**
     * Consecutive steps (thinking, tool calls) of an answer, folded into one line that says what
     * Nova is doing, or did; it opens to the separate steps. Same as Nova AI Desktop's StepGroup.
     */
    import Icon from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';
    import { isStepActive, stepsLine, type ConversationEntry } from '../steps';
    import ThinkingStep from './ThinkingStep.svelte';
    import ToolCard from './ToolCard.svelte';

    interface Props {
        group: Extract<ConversationEntry, { kind: 'group' }>;
        /** Nova is working on a step of this group. */
        running: boolean;
    }

    let { group, running }: Props = $props();

    let open = $state(false);
    const failed = $derived(group.failed > 0);
    const line = $derived(stepsLine(group.steps, running));
    const count = $derived(t.steps.count(group.steps.length));
</script>

<div class="group" class:open>
    <button class="summary" aria-expanded={open} aria-label={`${line} (${count})`} onclick={() => (open = !open)}>
        <span class="status" class:failed aria-hidden="true">
            {#if running}<span class="nova-spinner"></span>
            {:else}<Icon icon={failed ? 'exclamation-circle' : 'check2'} />{/if}
        </span>
        <span class="line" class:nova-working={running}>{line}</span>
        <span class="count">{count}</span>
        <span class="chevron"><Icon icon={open ? 'chevron-up' : 'chevron-down'} /></span>
    </button>
    {#if open}
        <div class="body">
            {#each group.steps as step (step.id)}
                {#if step.kind === 'thinking'}
                    <ThinkingStep text={step.text} durationMs={step.durationMs} running={running && isStepActive(step)} />
                {:else}
                    <ToolCard name={step.call.name} args={step.call.args} result={step.result} />
                {/if}
            {/each}
        </div>
    {/if}
</div>

<style lang="scss">
  .group {
    min-width: 0;
  }

  .summary {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    width: 100%;
    min-width: 0;
    padding: 0.15rem 0;
    border: 0;
    background: none;
    color: var(--color-text-muted);
    font: inherit;
    font-size: 0.82rem;
    text-align: left;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      color: var(--color-text-primary);
    }
  }

  .status {
    display: grid;
    place-items: center;
    width: 0.9rem;
    flex: none;
    color: var(--color-success);

    &.failed {
      color: var(--color-warning);
    }
  }

  .line {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count {
    flex: none;
    padding: 0 0.4rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-text-primary) 7%, transparent);
    font-size: 0.72rem;
  }

  .chevron {
    display: grid;
    flex: none;
    font-size: 0.7rem;
    opacity: 0;
  }

  .summary:hover .chevron,
  .summary:focus-visible .chevron,
  .open .chevron {
    opacity: 1;
  }

  .body {
    display: grid;
    gap: 0.1rem;
    margin: 0.15rem 0 0.4rem 0.4rem;
    padding: 0.1rem 0 0.1rem 0.85rem;
    border-left: 2px solid var(--color-border-primary);
  }

  @media (forced-colors: active) {
    .count {
      border: 1px solid CanvasText;
    }
  }
</style>

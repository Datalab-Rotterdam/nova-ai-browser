<script lang="ts">
    // A question Nova asked with ask_user. Same card as nova-ai-vscode's webview/src/chat/QuestionCard.svelte.
    import { untrack } from 'svelte';
    import Icon from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';
    import type { ChatItem } from '../chat.svelte';

    interface Props {
        item: Extract<ChatItem, { kind: 'question' }>;
        /** The answer, or undefined to skip and let Nova decide. */
        onanswer: (answer: string | undefined) => void;
    }

    let { item, onanswer }: Props = $props();

    // The recommended option starts selected; the user still confirms.
    let selected = $state<string[]>(untrack(() => item.options.filter((option) => option.recommended).map((option) => option.label)));
    let other = $state('');

    const answer = $derived([...selected, ...(other.trim() ? [other.trim()] : [])].join(', '));

    function toggle(label: string) {
        if (item.multiSelect) {
            selected = selected.includes(label) ? selected.filter((value) => value !== label) : [...selected, label];
        } else {
            selected = [label];
            other = '';
        }
    }

    function submit(event: SubmitEvent) {
        event.preventDefault();
        if (answer) onanswer(answer);
    }
</script>

<form class={`question ${item.status}`} onsubmit={submit} aria-label={t.panel.question.label}>
    <p class="prompt">
        <Icon icon="question-circle" />{item.question}
    </p>

    {#if item.status === 'pending'}
        {#if item.options.length}
            <div class="options" role={item.multiSelect ? 'group' : 'radiogroup'} aria-label={t.panel.question.options}>
                {#each item.options as option (option.label)}
                    <button
                            type="button"
                            class="option"
                            class:selected={selected.includes(option.label)}
                            role={item.multiSelect ? 'checkbox' : 'radio'}
                            aria-checked={selected.includes(option.label)}
                            onclick={() => toggle(option.label)}
                    >
                        <Icon class="mark" icon={item.multiSelect
                            ? (selected.includes(option.label) ? 'check-square-fill' : 'square')
                            : (selected.includes(option.label) ? 'record-circle' : 'circle')} />
                        <span class="option-copy">
                            <span class="label">
                                {option.label}
                                {#if option.recommended}<span class="badge">{t.panel.question.recommended}</span>{/if}
                            </span>
                            {#if option.description}<span class="description">{option.description}</span>{/if}
                        </span>
                    </button>
                {/each}
            </div>
        {/if}

        {#if item.allowOther}
            <input
                    class="nova-input"
                    bind:value={other}
                    oninput={() => { if (!item.multiSelect && other.trim()) selected = []; }}
                    placeholder={item.options.length ? t.panel.question.other : t.panel.question.own}
                    aria-label={t.panel.question.ownLabel}
            />
        {/if}

        <div class="actions">
            <button class="nova-button" type="submit" disabled={!answer}>{t.panel.question.answer}</button>
            <button class="nova-button secondary" type="button" onclick={() => onanswer(undefined)} title={t.panel.question.skipHint}>{t.panel.question.skip}</button>
        </div>
    {:else if item.status === 'answered'}
        <p class="result"><Icon icon="check2" />{item.answer}</p>
    {:else if item.status === 'skipped'}
        <p class="result muted">{t.panel.question.skipped}</p>
    {:else}
        <p class="result muted">{t.panel.question.closed}</p>
    {/if}
</form>

<style lang="scss">
  /* As Nova AI Desktop's QuestionCard: a card on the raised surface, in the brand colour while open. */
  .question {
    display: grid;
    gap: 0.6rem;
    padding: 0.75rem 0.85rem;
    border: 1px solid color-mix(in srgb, var(--color-primary) 55%, var(--color-border-primary));
    border-radius: 0.9rem;
    background: var(--color-background-secondary);
    font-size: 0.88rem;

    &:not(.pending) {
      border-color: var(--color-border-primary);
    }
  }

  p {
    margin: 0;
  }

  .prompt {
    display: flex;
    gap: 6px;
    font-weight: 600;
    overflow-wrap: anywhere;

    :global(.icon) {
      flex: none;
      margin-top: 0.15rem;
      color: var(--color-primary);
    }
  }

  .options {
    display: grid;
    gap: 4px;
  }

  .option {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 0.5rem 0.65rem;
    border: 1px solid var(--color-border-primary);
    border-radius: 0.6rem;
    background: none;
    color: var(--nova-fg);
    font: inherit;
    text-align: left;
    cursor: pointer;

    > :global(.mark) {
      flex: none;
      margin-top: 0.15rem;
      color: var(--nova-muted);
    }

    &:hover {
      background: var(--nova-hover);
      color: var(--nova-hover-fg);
    }

    &:focus-visible {
      outline: 1px solid var(--nova-focus);
      outline-offset: -1px;
    }

    &.selected {
      border-color: var(--nova-focus);
      background: color-mix(in srgb, var(--nova-focus) 10%, transparent);

      > :global(.mark) {
        color: var(--nova-focus);
      }
    }
  }

  .option-copy {
    display: grid;
    gap: 2px;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .label {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .badge {
    padding: 0 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--nova-brand-primary) 22%, transparent);
    color: var(--nova-fg);
    font-size: 0.8em;
    line-height: 16px;
  }

  .description {
    color: var(--nova-muted);
    font-size: 0.9em;
  }

  .actions {
    display: flex;
    gap: 6px;

    .nova-button {
      width: auto;
      padding: 0.25rem 0.9rem;
      border-radius: 0.5rem;
    }
  }

  .result {
    display: flex;
    gap: 6px;
    color: var(--nova-fg);
    overflow-wrap: anywhere;

    :global(.icon) {
      flex: none;
      color: var(--nova-success);
    }

    &.muted {
      color: var(--nova-muted);
    }
  }

  @media (forced-colors: active) {
    .option.selected {
      outline: 2px solid Highlight;
    }

    .badge {
      border: 1px solid CanvasText;
    }
  }
</style>

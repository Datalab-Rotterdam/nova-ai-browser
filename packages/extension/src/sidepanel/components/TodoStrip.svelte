<script lang="ts">
    // Nova's task list (todo_write). Same strip as nova-ai-vscode's webview/src/chat/TodoStrip.svelte.
    import Icon from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';
    import type { TodoItem } from '../agent/todos';

    interface Props {
        todos: TodoItem[];
        running: boolean;
        ondismiss: () => void;
    }

    let { todos, running, ondismiss }: Props = $props();
    let expanded = $state(false);

    const done = $derived(todos.filter((todo) => todo.status === 'completed').length);
    const current = $derived(todos.find((todo) => todo.status === 'in_progress'));
    const finished = $derived(done === todos.length);
    const summary = $derived(finished ? t.panel.todos.allDone : current?.content ?? todos.find((todo) => todo.status === 'pending')?.content ?? '');
</script>

<!-- A one-line strip above the composer; expands in place (height-capped) so the chat stays visible. -->
<section class="todos" aria-label={t.panel.todos.label}>
    <div class="bar">
        <button class="toggle" onclick={() => (expanded = !expanded)} aria-expanded={expanded} title={expanded ? t.panel.todos.collapse : t.panel.todos.expand}>
            <span class="lead" class:finished aria-hidden="true">
                {#if finished}<Icon icon="check-circle-fill" />{:else if running}<span class="nova-spinner"></span>{:else}<Icon icon="list-check" />{/if}
            </span>
            <span class="count">{done}/{todos.length}</span>
            <span class="summary">{summary}</span>
            <span class="progress" aria-hidden="true"><span style:width={`${(done / Math.max(1, todos.length)) * 100}%`}></span></span>
            <Icon icon={expanded ? 'chevron-down' : 'chevron-up'} />
        </button>
        <button class="close" title={t.panel.todos.close} aria-label={t.panel.todos.close} onclick={ondismiss}><Icon icon="x-lg" /></button>
    </div>

    {#if expanded}
        <ol>
            {#each todos as todo, index (index)}
                <li class={todo.status}>
                    <Icon class="mark" icon={todo.status === 'completed' ? 'check-circle' : todo.status === 'in_progress' ? 'record-circle' : 'circle'} />
                    <span>{todo.content}<span class="sr-only">{todo.status === 'completed' ? t.panel.todos.done : todo.status === 'in_progress' ? t.panel.todos.inProgress : ''}</span></span>
                </li>
            {/each}
        </ol>
    {/if}
</section>

<style lang="scss">
  .todos {
    flex: none;
    margin: 0 0 0.5rem;
    border: 1px solid var(--color-border-primary);
    border-radius: 0.9rem;
    background: var(--color-background-secondary);
    font-size: 0.85rem;
    overflow: hidden;
  }

  .bar {
    display: flex;
    align-items: center;
  }

  .toggle {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0.4rem 0.45rem 0.75rem;
    border: 0;
    background: none;
    color: var(--nova-fg);
    font: inherit;
    text-align: left;
    cursor: pointer;

    > :global(.icon) {
      flex: none;
      color: var(--nova-muted);
      font-size: 0.75rem;
    }

    &:focus-visible {
      outline: 1px solid var(--nova-focus);
      outline-offset: -1px;
    }
  }

  .lead {
    display: grid;
    flex: none;
    place-items: center;
    width: 1rem;
    color: var(--nova-muted);

    &.finished {
      color: var(--nova-success);
    }
  }

  .count {
    flex: none;
    color: var(--nova-muted);
    font-size: 0.9em;
    font-variant-numeric: tabular-nums;
  }

  .summary {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .progress {
    flex: none;
    width: 40px;
    height: 3px;
    border-radius: 2px;
    background: var(--nova-subtle-border);
    overflow: hidden;

    span {
      display: block;
      height: 100%;
      background: var(--nova-brand-primary);
      transition: width 0.3s ease;
    }
  }

  .close {
    display: grid;
    flex: none;
    place-items: center;
    width: 1.6rem;
    height: 1.6rem;
    margin-right: 0.3rem;
    padding: 0;
    border: 0;
    border-radius: 0.4rem;
    font-size: 0.75rem;
    background: none;
    color: var(--nova-muted);
    cursor: pointer;

    &:hover {
      background: var(--nova-hover);
      color: var(--nova-fg);
    }
  }

  ol {
    max-height: 30vh;
    margin: 0;
    padding: 0.3rem 0.85rem 0.55rem;
    overflow-y: auto;
    list-style: none;
    border-top: 1px solid var(--color-border-primary);

    li {
      display: flex;
      align-items: flex-start;
      gap: 0.5rem;
      padding: 0.15rem 0;

      :global(.mark) {
        flex: none;
        margin-top: 0.15rem;
        font-size: 0.8rem;
        color: var(--nova-muted);
      }

      &.completed {
        color: var(--nova-muted);
        text-decoration: line-through;

        :global(.mark) {
          color: var(--nova-success);
        }
      }

      &.in_progress {
        font-weight: 500;

        :global(.mark) {
          color: var(--color-primary);
        }
      }
    }
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @media (prefers-reduced-motion: reduce) {
    .progress span {
      transition: none;
    }
  }

  @media (forced-colors: active) {
    .progress span {
      background: Highlight;
    }
  }
</style>

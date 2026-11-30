<script lang="ts" generics="T extends string">
    /**
     * A small menu under the message box that picks one of a few options, each with an icon and a
     * line about it: what Nova may use (access) and the permissions. Ported from nova-ai-vscode's ModeMenu.
     */
    import Icon, { type Icons } from '$lib/client-lib/components/icons/Icon.svelte';
    import Tip from './Tip.svelte';

    interface Option {
        value: T;
        label: string;
        description: string;
        icon: Icons;
        /** Shown in the warning colour, such as "Allow all". */
        danger?: boolean;
        /** The icon in the success colour, such as a tab Nova may use. */
        ok?: boolean;
        /** The full name, for the tooltip, when the chip shows a short one. */
        long?: string;
    }

    interface Props {
        /** What the menu chooses, for screen readers: "Mode", "Permissions". */
        name: string;
        /** Tooltip of the chip. */
        title: string;
        options: readonly Option[];
        value: T;
        onchange: (value: T) => void;
        /** Shows the current option without a menu, such as a page Nova cannot use. */
        disabled?: boolean;
    }

    let { name, title, options, value, onchange, disabled = false }: Props = $props();

    let open = $state(false);
    let wrap: HTMLElement | undefined = $state();
    let chip: HTMLButtonElement | undefined = $state();

    const current = $derived(options.find((option) => option.value === value) ?? options[0]);

    /** Keep the menu inside the panel: up to 320px wide, shifted left when it would pass the right edge. */
    function fit(node: HTMLElement) {
        const margin = 8;
        const anchor = node.parentElement!.getBoundingClientRect();
        const width = Math.min(320, window.innerWidth - margin * 2);
        node.style.width = `${width}px`;
        node.style.left = `${Math.max(margin - anchor.left, Math.min(0, window.innerWidth - margin - width - anchor.left))}px`;
    }

    /** Focus the chosen row as the menu opens. */
    function focusCurrent(node: HTMLElement) {
        node.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    }

    function pick(next: T) {
        onchange(next);
        open = false;
    }

    function onKey(event: KeyboardEvent) {
        const move = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
        if (!move || !wrap) return;
        event.preventDefault();
        const items = [...wrap.querySelectorAll<HTMLElement>('[data-menu-item]')];
        const index = items.indexOf(document.activeElement as HTMLElement);
        items[(index + move + items.length) % items.length]?.focus();
    }

    // Close on outside click or Escape.
    $effect(() => {
        if (!open) return;
        const onDown = (event: Event) => {
            if (wrap && !wrap.contains(event.target as Node)) open = false;
        };
        const onEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') open = false;
        };
        window.addEventListener('pointerdown', onDown);
        window.addEventListener('keydown', onEscape, true);
        return () => {
            window.removeEventListener('pointerdown', onDown);
            window.removeEventListener('keydown', onEscape, true);
        };
    });
</script>

<div class="drop" bind:this={wrap}>
    <button
            bind:this={chip}
            class="chip"
            class:warn={current.danger}
            class:ok={current.ok}
            type="button"
            aria-haspopup={disabled ? undefined : 'menu'}
            aria-expanded={disabled ? undefined : open}
            aria-label={`${name}: ${current.label}`}
            aria-disabled={disabled || undefined}
            class:static={disabled}
            onclick={() => { if (!disabled) open = !open; }}
    >
        <Icon icon={current.icon} />
        <span class="label choice-label">{current.label}</span>
        {#if !disabled}<Icon class="caret choice-caret" icon="chevron-expand" />{/if}
    </button>
    {#if chip}<Tip target={chip} hidden={open} label={current.long ?? `${name}: ${current.label}`} detail={current.description || title} />{/if}
    {#if open}
        <!-- svelte-ignore a11y_interactive_supports_focus -->
        <div class="pop" role="menu" aria-label={name} onkeydown={onKey} use:fit use:focusCurrent>
            {#each options as option (option.value)}
                <button
                        class="row"
                        class:current={option.value === value}
                        class:danger={option.danger}
                        type="button"
                        role="menuitemradio"
                        aria-checked={option.value === value}
                        data-menu-item
                        onclick={() => pick(option.value)}
                >
                    <Icon class="lead" icon={option.icon} />
                    <span class="text">
                        <span class="name">{option.label}</span>
                        <span class="desc">{option.description}</span>
                    </span>
                    {#if option.value === value}<Icon class="tick" icon="check-lg" />{/if}
                </button>
            {/each}
        </div>
    {/if}
</div>

<style lang="scss">
  .drop {
    position: relative;
    min-width: 0;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    max-width: 100%;
    height: 1.75rem;
    padding: 0 0.5rem;
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 0.78rem;
    cursor: pointer;

    &:hover,
    &[aria-expanded="true"] {
      background: var(--nova-hover);
      color: var(--nova-fg);
    }

    &.warn {
      color: var(--nova-warning);
    }

    &.ok > :global(.icon:first-child) {
      color: var(--color-success);
    }
  }

  .label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chip.static {
    cursor: default;

    &:hover {
      background: transparent;
      color: var(--color-text-muted);
    }
  }

  .chip :global(.caret) {
    font-size: 0.65rem;
    opacity: 0.6;
  }

  .pop {
    position: absolute;
    bottom: calc(100% + 4px);
    left: 0;
    z-index: 40;
    padding: 0.3rem;
    border: 1px solid var(--color-border-primary);
    border-radius: 1rem;
    background: var(--color-background-secondary);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.18);
  }

  .row {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 100%;
    padding: 0.45rem 0.65rem;
    border: 0;
    border-radius: 0.7rem;
    background: transparent;
    color: var(--nova-fg);
    font: inherit;
    font-size: 0.85rem;
    text-align: left;
    cursor: pointer;

    &:hover,
    &:focus-visible,
    &.current {
      background: var(--color-background-tertiary);
      outline: none;
    }

    &.danger :global(.lead) {
      color: var(--nova-warning);
    }
  }

  .row :global(.lead) {
    margin-top: 0.15rem;
    color: var(--nova-muted);
  }

  .text {
    display: grid;
    flex: 1;
    min-width: 0;
    gap: 1px;
  }

  .name {
    font-weight: 500;
  }

  .desc {
    color: var(--nova-muted);
    font-size: 0.9em;
    overflow-wrap: anywhere;
  }

  .row :global(.tick) {
    margin-top: 0.15rem;
    color: var(--nova-focus);
  }

  @media (forced-colors: active) {
    .row:focus-visible {
      outline: 1px solid Highlight;
    }
  }

  /* Too narrow for the label: the icon (warning color for "Allow all") still shows the mode. */
  @media (max-width: 200px) {
    .label {
      display: none;
    }
  }
</style>

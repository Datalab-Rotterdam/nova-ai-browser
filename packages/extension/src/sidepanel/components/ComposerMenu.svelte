<script lang="ts">
    /**
     * The options of the message box behind one button, like the "+" menu of Nova AI Desktop's
     * composer: the mode, whether Nova may use this tab, the permissions, and what the chat used.
     * The box itself then shows only the model and what differs from the usual.
     */
    import { formatCost, formatTokens, type Usage } from '@datalabrotterdam/nova-ai-browser-protocol';
    import Icon, { type Icons } from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';
    import { CHAT_MODE_OPTIONS, PERMISSION_OPTIONS, type ApprovalMode, type ChatMode } from '../../lib/settings';
    import type { CurrentTab } from '../currentTab.svelte';
    import Tip from './Tip.svelte';

    interface Props {
        chatMode: ChatMode;
        onchatmode: (mode: ChatMode) => void;
        approvalMode: ApprovalMode;
        onapprovalmode: (mode: ApprovalMode) => void;
        currentTab: CurrentTab;
        usage: Usage;
        vision: boolean;
        /** Opens the file picker for photos and documents (Nova AI Desktop's "Add files"). */
        onattach?: () => void;
    }

    let { chatMode, onchatmode, approvalMode, onapprovalmode, currentTab, usage, vision, onattach }: Props = $props();

    let open = $state(false);
    let wrap: HTMLElement | undefined = $state();
    let trigger: HTMLButtonElement | undefined = $state();
    const browsing = $derived(chatMode === 'browser');

    interface Row {
        key: string;
        icon: Icons;
        label: string;
        hint: string;
        checked: boolean;
        danger?: boolean;
        pick: () => void;
    }

    const modeRows = $derived<Row[]>(CHAT_MODE_OPTIONS.map((option) => ({
        key: option.mode,
        icon: option.icon,
        label: t.panel.mode[option.mode],
        hint: option.mode === 'browser' ? t.panel.mode.browserHint : t.panel.mode.chatHint,
        checked: chatMode === option.mode,
        pick: () => onchatmode(option.mode)
    })));
    const tabRows = $derived<Row[]>([
        { key: 'allowed', icon: 'window', label: t.panel.tab.allowed, hint: t.panel.tab.allowedHint(currentTab.host), checked: currentTab.allowed, pick: () => void currentTab.setAllowed(true) },
        { key: 'private', icon: 'eye-slash', label: t.panel.tab.private, hint: t.panel.tab.privateHint(currentTab.host), checked: !currentTab.allowed, pick: () => void currentTab.setAllowed(false) }
    ]);
    const permissionRows = $derived<Row[]>(PERMISSION_OPTIONS.map((option) => ({
        key: option.mode,
        icon: option.icon,
        label: t.panel.permissions[option.mode],
        hint: option.mode === 'ask' ? t.panel.permissions.askHint : t.panel.permissions.autoAllHint,
        checked: approvalMode === option.mode,
        danger: option.mode === 'autoAll',
        pick: () => onapprovalmode(option.mode)
    })));

    /** "12k in · 3k out · €0.01" for this chat, with the details in its tooltip. */
    const usageLine = $derived.by(() => {
        if (!usage.requests) return undefined;
        const about = usage.estimated ? '~' : '';
        const parts = [`${about}${formatTokens(usage.inputTokens)} ${t.panel.usage.input}`, `${about}${formatTokens(usage.outputTokens)} ${t.panel.usage.output}`];
        if (usage.cost > 0) parts.push(`${usage.costComplete ? '' : '≥'}${formatCost(usage.cost, usage.currency)}`);
        return parts.join(' · ');
    });
    const usageDetail = $derived([
        t.panel.usage.requests(usage.requests),
        usage.cachedTokens ? t.panel.usage.cached(formatTokens(usage.cachedTokens)) : '',
        usage.estimated ? t.panel.usage.estimated : '',
        usage.cost > 0 && !usage.costComplete ? t.panel.usage.lowerBound : '',
        usage.cost === 0 && usage.requests ? t.panel.usage.noPrice : ''
    ].filter(Boolean).join('\n'));

    /** Keep the menu inside the panel: up to 320px wide, shifted left when it would pass the right edge. */
    function fit(node: HTMLElement) {
        const margin = 8;
        const anchor = node.parentElement!.getBoundingClientRect();
        const width = Math.min(320, window.innerWidth - margin * 2);
        node.style.width = `${width}px`;
        node.style.left = `${Math.max(margin - anchor.left, Math.min(0, window.innerWidth - margin - width - anchor.left))}px`;
        node.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    }

    function choose(row: Row) {
        row.pick();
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

{#snippet section(title: string, rows: Row[])}
    <div class="section" role="group" aria-label={title}>
        <div class="heading">{title}</div>
        {#each rows as row (row.key)}
            <button class="row" class:current={row.checked} class:danger={row.danger} type="button" role="menuitemradio"
                    aria-checked={row.checked} data-menu-item onclick={() => choose(row)}>
                <Icon class="lead" icon={row.icon} />
                <span class="text">
                    <span class="name">{row.label}</span>
                    <span class="desc">{row.hint}</span>
                </span>
                {#if row.checked}<Icon class="tick" icon="check-lg" />{/if}
            </button>
        {/each}
    </div>
{/snippet}

<div class="drop" bind:this={wrap}>
    <button bind:this={trigger} class="trigger" type="button" aria-haspopup="menu" aria-expanded={open} aria-label={t.panel.menu.button}
            onclick={() => (open = !open)}>
        <Icon icon="sliders" />
    </button>
    {#if trigger}<Tip target={trigger} hidden={open} label={t.panel.menu.button} detail={browsing ? t.panel.menu.hintBrowser : t.panel.menu.hintChat} />{/if}
    {#if open}
        <!-- svelte-ignore a11y_interactive_supports_focus -->
        <div class="pop" role="menu" aria-label={t.panel.menu.button} onkeydown={onKey} use:fit>
            {#if onattach}
                <div class="section">
                    <button class="row" type="button" role="menuitem" data-menu-item onclick={() => { open = false; onattach(); }}>
                        <Icon class="lead" icon="paperclip" />
                        <span class="text">
                            <span class="name">{t.panel.attach.add}</span>
                            <span class="desc">{t.panel.attach.addHint}</span>
                        </span>
                    </button>
                </div>
            {/if}
            {@render section(t.panel.mode.name, modeRows)}
            {#if browsing}
                {#if currentTab.tab && currentTab.usable}
                    {@render section(t.panel.tab.name, tabRows)}
                {:else if currentTab.tab}
                    <div class="section">
                        <div class="heading">{t.panel.tab.name}</div>
                        <p class="note"><Icon icon="slash-circle" />{t.panel.tab.unusableHint}</p>
                    </div>
                {/if}
                {@render section(t.panel.permissions.name, permissionRows)}
            {/if}
            <div class="footer">
                {#if browsing}
                    <span>
                        <Icon icon={vision ? 'eye' : 'text-paragraph'} />{vision ? t.panel.composer.visionHint : t.panel.composer.textHint}
                    </span>
                {/if}
                {#if usageLine}
                    <Tip label={`${t.panel.menu.usage}: ${usageLine}`} detail={usageDetail}>
                        <span class="usage"><Icon icon="activity" />{t.panel.menu.usage}: {usageLine}</span>
                    </Tip>
                {/if}
            </div>
        </div>
    {/if}
</div>

<style lang="scss">
  .drop {
    position: relative;
    flex: none;
  }

  /* The square button at the start of the toolbar, as Nova AI Desktop's "+". */
  .trigger {
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    padding: 0;
    border: 0;
    border-radius: 0.5rem;
    background: var(--color-background-tertiary);
    color: var(--color-text-primary);
    font-size: 0.9rem;
    cursor: pointer;

    &:hover,
    &[aria-expanded='true'] {
      background: color-mix(in srgb, var(--color-text-primary) 12%, var(--color-background-tertiary));
    }
  }

  .pop {
    position: absolute;
    bottom: calc(100% + 0.5rem);
    left: 0;
    z-index: 40;
    display: grid;
    gap: 0.25rem;
    max-height: 70vh;
    padding: 0.3rem;
    overflow-y: auto;
    border: 1px solid var(--color-border-primary);
    border-radius: 1rem;
    background: var(--color-background-secondary);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.18);
  }

  .section + .section {
    padding-top: 0.25rem;
    border-top: 1px solid var(--color-border-primary);
  }

  .heading {
    padding: 0.35rem 0.65rem 0.15rem;
    color: var(--color-text-muted);
    font-size: 0.7rem;
    font-weight: 500;
    letter-spacing: 0.02em;
    text-transform: uppercase;
  }

  .row {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 100%;
    padding: 0.4rem 0.65rem;
    border: 0;
    border-radius: 0.7rem;
    background: transparent;
    color: var(--color-text-primary);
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
      color: var(--color-warning);
    }
  }

  .row :global(.lead) {
    margin-top: 0.15rem;
    color: var(--color-text-muted);
  }

  .row :global(.tick) {
    margin-top: 0.15rem;
    color: var(--color-primary);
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
    color: var(--color-text-muted);
    font-size: 0.75rem;
    overflow-wrap: anywhere;
  }

  .note {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
    padding: 0.2rem 0.65rem 0.45rem;
    color: var(--color-text-muted);
    font-size: 0.78rem;
  }

  .footer {
    display: grid;
    gap: 0.2rem;
    padding: 0.45rem 0.65rem 0.35rem;
    border-top: 1px solid var(--color-border-primary);
    color: var(--color-text-muted);
    font-size: 0.72rem;

    span {
      display: flex;
      gap: 0.4rem;
      align-items: baseline;
    }
  }

  @media (forced-colors: active) {
    .row:focus-visible {
      outline: 1px solid Highlight;
    }
  }
</style>

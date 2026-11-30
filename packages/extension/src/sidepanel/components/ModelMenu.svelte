<script lang="ts">
    // Ported from nova-ai-vscode webview/src/chat/ModelMenu.svelte; keep the two in sync.
    import type { ModelResponse } from '@datalabrotterdam/nova-sdk';
    import Icon from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';
    import Tip from './Tip.svelte';
    import { hasThinkingSwitch, modelEfforts } from '@datalabrotterdam/nova-ai-browser-protocol';
    import { effortToSend, recommendedEffort } from '../../lib/effort';
    import type { ChatMode } from '../../lib/settings';
    import EffortGrid from './EffortGrid.svelte';

    interface Props {
        models: ModelResponse[];
        modelId: string;
        /** The chosen effort ('' follows the advice); the menu shows what is actually sent (`effortToSend`). */
        effort: string;
        /** The advised level depends on it: lower for browser tasks than for a chat. */
        chatMode: ChatMode;
        onmodel: (modelId: string) => void;
        oneffort: (effort: string) => void;
    }

    let { models, modelId, effort, chatMode, onmodel, oneffort }: Props = $props();

    const PLATFORM = 'https://platform.nova.datalabrotterdam.nl';

    let open = $state(false);
    let query = $state('');
    let wrap: HTMLElement | undefined = $state();
    let chip: HTMLButtonElement | undefined = $state();

    const current = $derived(models.find((m) => m.id === modelId));
    const shown = $derived.by(() => {
        const words = query.toLowerCase().split(/\s+/).filter(Boolean);
        return models.filter((m) => {
            const hay = `${m.id} ${m.name ?? ''} ${description(m)}`.toLowerCase();
            return words.every((word) => hay.includes(word));
        });
    });
    const efforts = $derived(modelEfforts(current));
    const thinkingSwitch = $derived(hasThinkingSwitch(current));
    const level = $derived(effortToSend(current, effort, chatMode));
    const recommended = $derived(recommendedEffort(current, chatMode));
    /** Above the advice, or below it: says what the difference costs or gains. */
    const versus = $derived(recommended && level ? Math.sign(efforts.indexOf(level) - efforts.indexOf(recommended)) : 0);
    const effortIndex = $derived(Math.max(0, efforts.indexOf(level ?? '')));
    const label = (value: string) => t.panel.model.effortLevels[value] ?? value[0].toUpperCase() + value.slice(1);

    /** Picks the level at index `index` (clamped), when it is not the chosen one already. */
    function pickEffort(index: number) {
        const value = efforts[Math.min(efforts.length - 1, Math.max(0, index))];
        // The setting comes back a moment later; `sent` keeps a drag from saving the same level twice.
        if (!value || value === (dragging ? sent : level)) return;
        sent = value;
        oneffort(value === recommended ? '' : value);
    }

    let sent: string | undefined;

    /** The stop nearest to the pointer: stops sit 11px in from each end (half a thumb plus padding). */
    function effortAt(slider: HTMLElement, clientX: number): number {
        const rect = slider.getBoundingClientRect();
        const step = (rect.width - 22) / (efforts.length - 1);
        return Math.round((clientX - rect.left - 11) / step);
    }

    /** Dragging along the track moves the thumb from stop to stop; a click still picks one. */
    let dragging = false;

    function onSliderDown(event: PointerEvent) {
        if (event.button !== 0) return;
        const slider = event.currentTarget as HTMLElement;
        dragging = true;
        sent = level;
        slider.setPointerCapture(event.pointerId);
        pickEffort(effortAt(slider, event.clientX));
    }

    function onSliderMove(event: PointerEvent) {
        if (dragging) pickEffort(effortAt(event.currentTarget as HTMLElement, event.clientX));
    }

    function onSliderUp(event: PointerEvent) {
        dragging = false;
        (event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId);
    }

    /** Arrow keys step through the levels, as on a native slider. */
    function onSliderKey(event: KeyboardEvent) {
        const by = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1
            : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
        const to = event.key === 'Home' ? 0 : event.key === 'End' ? efforts.length - 1 : effortIndex + by;
        if (!by && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        pickEffort(to);
        const slider = event.currentTarget as HTMLElement;
        requestAnimationFrame(() => slider.querySelectorAll<HTMLButtonElement>('.stop')[Math.min(efforts.length - 1, Math.max(0, to))]?.focus());
    }

    /** Model descriptions may hold markup; the menu shows plain text. */
    function description(model: ModelResponse): string {
        return (model.description ?? '').replace(/<\/?[a-z][a-z0-9]*\b[^>]*>/gi, ' ').replace(/\s+/g, ' ').trim();
    }

    /** Keep the menu inside the panel: up to 320px wide, shifted left when it would pass the right edge. */
    function fit(node: HTMLElement) {
        const margin = 8;
        const anchor = node.parentElement!.getBoundingClientRect();
        const width = Math.min(320, window.innerWidth - margin * 2);
        node.style.width = `${width}px`;
        node.style.left = `${Math.max(margin - anchor.left, Math.min(0, window.innerWidth - margin - width - anchor.left))}px`;
    }

    /** Focus the search box as the menu opens. */
    const focus = (node: HTMLInputElement) => node.focus();

    /** Arrow keys walk the search box and the model rows; Enter in the search box picks the first match. */
    function onKey(event: KeyboardEvent) {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement && shown[0]) {
            event.preventDefault();
            onmodel(shown[0].id);
            return;
        }
        const move = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
        if (!move || !wrap) return;
        event.preventDefault();
        const items = [...wrap.querySelectorAll<HTMLElement>('[data-nav]')];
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
            class="chip"
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            bind:this={chip}
            aria-label={t.panel.model.label}
            disabled={!models.length}
            onclick={() => {
                open = !open;
                query = '';
            }}
    >
        <span class="label model-label">
            {current?.name ?? current?.id ?? (models.length ? t.panel.model.pick : t.panel.model.none)}{#if efforts.length > 1 && level && !thinkingSwitch}{' '}<span class="detail" class:xhigh={level === 'xhigh'}>({label(level)})</span>{/if}
        </span>
        <Icon class="caret" icon="chevron-expand" />
    </button>
    {#if chip}
        <Tip target={chip} hidden={open} label={`${t.panel.model.label}: ${current?.name ?? current?.id ?? t.panel.model.pick}`}
             detail={efforts.length > 1 && level ? (thinkingSwitch ? `${t.panel.model.thinking}: ${level === 'none' ? t.panel.model.off : t.panel.model.on}` : `${t.panel.model.effort}: ${label(level)}`) : t.panel.model.hint} />
    {/if}
    {#if open}
        <!-- svelte-ignore a11y_interactive_supports_focus -->
        <div class="pop" role="menu" aria-label={t.panel.model.label} onkeydown={onKey} use:fit>
            <input class="search" data-nav type="search" placeholder={t.panel.model.search} aria-label={t.panel.model.search} bind:value={query} use:focus />
            <div class="list">
                {#each shown as model (model.id)}
                    <div class="item" class:current={model.id === modelId}>
                        <button
                                class="row"
                                data-nav
                                type="button"
                                role="menuitemradio"
                                aria-checked={model.id === modelId}
                                onclick={() => onmodel(model.id)}
                        >
                            <span class="text">
                                <span class="name">{model.name ?? model.id}</span>
                                {#if description(model)}<span class="desc">{description(model)}</span>{/if}
                            </span>
                            {#if model.id === modelId}<Icon class="tick" icon="check-lg" />{/if}
                        </button>
                        <Tip label={t.panel.model.viewOnPlatform(model.name ?? model.id)}>
                            <a
                                    class="info"
                                    href="{PLATFORM}/dashboard/models/{encodeURIComponent(model.id)}"
                                    target="_blank"
                                    rel="noreferrer"
                                    aria-label={t.panel.model.viewOnPlatform(model.name ?? model.id)}
                            ><Icon icon="info-circle" /></a>
                        </Tip>
                    </div>
                {/each}
                {#if !shown.length}<p class="empty">{t.panel.model.noMatch}</p>{/if}
            </div>
            {#if efforts.length > 1}
                <div class="rule"></div>
                <div class="effort" class:levels={!thinkingSwitch}>
                    {#if !thinkingSwitch}<EffortGrid on={level === 'xhigh'} />{/if}
                    {#if thinkingSwitch}
                        <label class="switch">
                            <span>{t.panel.model.thinking}</span>
                            <input
                                    type="checkbox"
                                    role="switch"
                                    checked={level !== 'none'}
                                    onchange={(event) => oneffort(event.currentTarget.checked ? 'medium' : 'none')}
                            />
                        </label>
                    {:else}
                        <!-- Two lines: the name and the level, then the slider over the full width. -->
                        <div class="effort-head">
                            <span>{t.panel.model.effort}</span>
                            <span class="level" class:xhigh={level === 'xhigh'}>{label(level ?? efforts[0])}{#if level && level === recommended}<span class="badge">{t.panel.model.recommended}</span>{/if}</span>
                        </div>
                        <div
                                class="slider"
                                role="radiogroup"
                                tabindex="-1"
                                aria-label={t.panel.model.effort}
                                onpointerdown={onSliderDown}
                                onpointermove={onSliderMove}
                                onpointerup={onSliderUp}
                                onpointercancel={onSliderUp}
                                onkeydown={onSliderKey}
                        >
                            <span class="fill" style="width: calc(9px + {effortIndex} * (100% - 22px) / {efforts.length - 1} + 11px)"></span>
                            <span class="thumb" style="left: calc(2px + {effortIndex} * (100% - 22px) / {efforts.length - 1})"></span>
                            {#each efforts as value (value)}
                                <button
                                        class="stop"
                                        class:recommended={value === recommended}
                                        type="button"
                                        role="radio"
                                        aria-checked={value === level}
                                        aria-label={value === recommended ? `${label(value)} (${t.panel.model.recommended})` : label(value)}
                                        tabindex={value === level ? 0 : -1}
                                        onclick={() => pickEffort(efforts.indexOf(value))}
                                ></button>
                            {/each}
                        </div>
                        {#if recommended}
                            <!-- Always two lines high, whatever it says: the menu hangs from its bottom, so a
                                 taller advice would push the slider up while it is being dragged. -->
                            <p class="advice">
                                <Icon icon={versus === 0 ? 'lightbulb' : 'info-circle'} />
                                <span class="advice-text">
                                    {#if versus === 0}
                                        {chatMode === 'chat' ? t.panel.model.adviceChat(label(recommended)) : t.panel.model.adviceBrowser(label(recommended))}
                                    {:else}
                                        {versus > 0 ? t.panel.model.moreThinking : t.panel.model.lessThinking}
                                        <button class="use" type="button" onclick={() => oneffort('')}>{t.panel.model.useRecommended}: {label(recommended)}</button>
                                    {/if}
                                </span>
                            </p>
                        {/if}
                    {/if}
                </div>
            {/if}
        </div>
    {/if}
</div>

<style lang="scss">
  .drop {
    position: relative;
    min-width: 0;
    max-width: 55%;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    max-width: 100%;
    height: 1.75rem;
    padding: 0 0.6rem;
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    color: var(--color-text-primary);
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;

    &:hover:not(:disabled),
    &[aria-expanded="true"] {
      background: var(--nova-hover);
      color: var(--nova-fg);
    }

    &:disabled {
      cursor: default;
    }
  }

  .label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chip :global(.caret) {
    flex: none;
    font-size: 0.7rem;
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

  .search {
    box-sizing: border-box;
    width: 100%;
    margin-bottom: 4px;
    padding: 0.4rem 0.65rem;
    border: 1px solid var(--color-border-primary);
    border-radius: 0.7rem;
    background: var(--nova-input-bg, transparent);
    color: var(--nova-input-fg, var(--nova-fg));
    font: inherit;
    font-size: 0.9em;

    &:focus {
      border-color: var(--nova-focus);
      outline: none;
    }
  }

  .empty {
    margin: 0;
    padding: 6px 8px;
    color: var(--nova-muted);
    font-size: 0.9em;
  }

  /* About five rows; the rest scrolls, and the effort slider stays in view. */
  .list {
    max-height: 200px;
    overflow-x: hidden;
    overflow-y: auto;
  }

  .rule {
    height: 1px;
    margin: 6px 4px;
    background: var(--nova-subtle-border, var(--nova-border));
  }

  .item {
    display: flex;
    align-items: center;
    border-radius: 0.7rem;

    &:hover,
    &:focus-within,
    &.current {
      background: var(--color-background-tertiary);
    }
  }

  .info {
    flex: none;
    align-self: flex-start;
    margin: 0.3rem 0.3rem 0 0;
    padding: 0.25rem;
    border-radius: 0.4rem;
    color: var(--nova-muted);
    text-decoration: none;

    &:hover {
      color: var(--nova-link, var(--nova-fg));
    }
  }

  .row {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    flex: 1;
    min-width: 0;
    padding: 0.45rem 0.65rem;
    border: 0;
    border-radius: 0.7rem;
    background: transparent;
    color: var(--nova-fg);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:focus-visible {
      outline: none;
    }
  }

  .text {
    display: grid;
    flex: 1;
    min-width: 0;
  }

  .name {
    overflow: hidden;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .desc {
    overflow: hidden;
    color: var(--nova-muted);
    font-size: 0.85em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row :global(.tick) {
    margin-top: 0.15rem;
    color: var(--nova-focus);
  }

  .effort {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 4px 8px;
    color: var(--nova-fg);
  }

  .switch {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: space-between;
    cursor: pointer;
  }

  /* A track with a sliding thumb; on is filled like the effort slider. */
  .switch input {
    appearance: none;
    position: relative;
    flex: none;
    width: 34px;
    height: 20px;
    margin: 0;
    border-radius: 999px;
    background: var(--nova-hover);
    cursor: pointer;
    transition: background 0.12s ease;

    &::after {
      content: "";
      position: absolute;
      top: 2px;
      left: 2px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: var(--nova-muted);
      transition: transform 0.12s ease, background 0.12s ease;
    }

    &:checked {
      background: var(--nova-button-bg, var(--nova-focus));
    }

    &:checked::after {
      background: #fff;
      transform: translateX(14px);
    }

    &:focus-visible {
      outline: 1px solid var(--nova-focus);
      outline-offset: 2px;
    }
  }

  .level {
    color: var(--nova-muted);
  }

  /* With levels: the name and level on one line, the slider and the advice under it. */
  .effort.levels {
    position: relative;
    isolation: isolate;
    flex-direction: column;
    align-items: stretch;
    gap: 0.45rem;
    margin-top: 2px;
    padding: 0.55rem 0.6rem 0.5rem;
    border-radius: 0.8rem;
  }

  .effort-head {
    display: flex;
    white-space: nowrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.85rem;

    > span:first-child {
      font-weight: 600;
    }

    .level {
      display: inline-flex;
      align-items: baseline;
      gap: 0.4rem;
      min-width: 0;
      text-align: right;
    }
  }

  .badge {
    padding: 0.05rem 0.4rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-primary) 18%, transparent);
    color: var(--color-text-primary);
    font-size: 0.7rem;
    -webkit-text-fill-color: currentColor;
  }

  /*
   * Extra high, as in Nova AI Desktop: the level is a slow gradient between a light and a deeper
   * tint of the brand's violet, drifting along (in the chip and in the menu).
   */
  .detail.xhigh,
  .level.xhigh {
    --tint-light: color-mix(in srgb, var(--color-primary) 45%, white);
    --tint-deep: color-mix(in srgb, var(--color-primary) 85%, white);
    background-image: linear-gradient(90deg, var(--tint-light) 0%, var(--tint-deep) 25%, var(--tint-light) 50%, var(--tint-deep) 75%, var(--tint-light) 100%);
    background-size: 200% 100%;
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
    animation: effort-shimmer 7s linear infinite reverse;
  }

  @keyframes effort-shimmer {
    from {
      background-position: 0% 0;
    }

    to {
      background-position: 200% 0;
    }
  }

  .advice {
    --line: 1.4em;
    display: flex;
    align-items: flex-start;
    gap: 0.4rem;
    height: calc(2 * var(--line));
    margin: 0;
    color: var(--nova-muted);
    font-size: 0.75rem;
    line-height: var(--line);

    > :global(.icon) {
      flex: none;
      line-height: var(--line);
    }
  }

  /* At most two lines; the texts are written to fit, this only guards a narrow panel. */
  .advice-text {
    display: -webkit-box;
    min-width: 0;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .use {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-primary);
    font: inherit;
    font-weight: 600;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .detail.xhigh,
    .level.xhigh {
      animation: none;
    }
  }

  /* A pill with one stop per level and a thumb on the chosen one. */
  .slider {
    position: relative;
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    height: 22px;
    padding: 0 2px;
    border-radius: 999px;
    background: var(--nova-hover);
    cursor: pointer;
    /* Dragging moves the thumb instead of selecting text or scrolling. */
    touch-action: none;
    user-select: none;
  }

  .stop {
    position: relative;
    z-index: 1;
    width: 18px;
    height: 22px;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;

    /* The ring goes on the thumb (below), not a square around the dot. */
    &:focus-visible {
      outline: none;
    }

    &::after {
      content: "";
      position: absolute;
      top: 50%;
      left: 50%;
      width: 4px;
      height: 4px;
      border-radius: 50%;
      background: var(--nova-muted);
      opacity: 0.6;
      transform: translate(-50%, -50%);
    }
  }

  /* The advised level: a slightly larger dot with a ring, so it can be found without the text. */
  .stop.recommended::after {
    width: 6px;
    height: 6px;
    background: var(--color-text-primary);
    opacity: 0.8;
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-text-primary) 25%, transparent);
  }

  .slider:has(.stop:focus-visible) .thumb {
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 45%, transparent);
  }

  /* Progress: everything up to and including the chosen level. */
  .fill {
    position: absolute;
    top: 0;
    left: 0;
    height: 100%;
    max-width: 100%;
    border-radius: 999px;
    background: color-mix(in srgb, var(--nova-button-bg, var(--nova-focus)) 55%, transparent);
    transition: width 0.12s ease;
    pointer-events: none;
  }

  .thumb {
    z-index: 2;
    position: absolute;
    top: 2px;
    left: 2px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--nova-button-bg, var(--nova-focus));
    transition: left 0.12s ease;
    pointer-events: none;
  }
</style>

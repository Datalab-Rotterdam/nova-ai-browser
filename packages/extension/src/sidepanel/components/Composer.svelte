<script lang="ts">
    // The message box as Nova AI Desktop has it (its Composer), with browser actions in the toolbar.
    import Icon from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';
    import { matchShortcuts, type Shortcut } from '@datalabrotterdam/nova-ai-browser-protocol';
    import type { ModelResponse } from '@datalabrotterdam/nova-sdk';
    import { CHAT_MODE_OPTIONS, PERMISSION_OPTIONS, type ApprovalMode, type ChatMode } from '../../lib/settings';
    import type { QueuedMessage } from '../chat.svelte';
    import ModelMenu from './ModelMenu.svelte';
    import ChoiceMenu from './ChoiceMenu.svelte';
    import ComposerMenu from './ComposerMenu.svelte';
    import Tip from './Tip.svelte';
    import DictationWave from './DictationWave.svelte';
    import { canRecord, Dictation } from '../dictation.svelte';
    import { clock, insertDictated } from '../dictated';
    import { ACCEPT, isDocumentFile, isImageFile, MAXIMUM_DOCUMENTS, MAXIMUM_IMAGES, readAttachment, type Attachment } from '../attachments';
    import { openImage } from '../viewer.svelte';
    import { tick } from 'svelte';
    import type { Usage } from '@datalabrotterdam/nova-ai-browser-protocol';
    import type { CurrentTab } from '../currentTab.svelte';

    interface Props {
        running: boolean;
        /** Nova waits for the answer to a question: sending answers it. */
        asking?: boolean;
        disabled: boolean;
        models: ModelResponse[];
        modelId: string;
        effort: string;
        vision: boolean;
        approvalMode: ApprovalMode;
        /** Browser: Nova uses the browser. Chat: a plain chat. */
        chatMode: ChatMode;
        value?: string;
        queue: QueuedMessage[];
        /** Saved prompts offered while typing /name. */
        shortcuts?: Shortcut[];
        onsend: (text: string, attachments: Attachment[]) => void;
        onqueuemode: (id: number, mode: QueuedMessage['mode']) => void;
        onqueueremove: (id: number) => void;
        onqueuesendnow: (id: number) => void;
        onstop: () => void;
        onmodel: (modelId: string) => void;
        oneffort: (effort: string) => void;
        onapprovalmode: (mode: ApprovalMode) => void;
        onchatmode: (mode: ChatMode) => void;
        /** The tab the user is looking at: shown in the toolbar, with whether Nova may use it. */
        currentTab: CurrentTab;
        /** What this chat used, shown in the options menu. */
        usage: Usage;
        /** Turns a dictated recording into text; without it (no speech-to-text model) there is no microphone. */
        ontranscribe?: (audio: Blob) => Promise<string>;
        /** Shows what went wrong while dictating. */
        onnotice?: (message: string) => void;
    }

    let { running, asking = false, disabled, models, modelId, effort, vision, approvalMode, chatMode, value = $bindable(''), queue, shortcuts = [], onsend, onqueuemode, onqueueremove, onqueuesendnow, onstop, onmodel, oneffort, onapprovalmode, onchatmode, currentTab, usage, ontranscribe, onnotice }: Props = $props();
    const canDictate = $derived(Boolean(ontranscribe) && !disabled && canRecord());
    const browsing = $derived(chatMode === 'browser');
    const modeOptions = $derived(CHAT_MODE_OPTIONS.map((option) => ({
        value: option.mode,
        label: t.panel.mode[option.mode],
        description: option.mode === 'browser' ? t.panel.mode.browserHint : t.panel.mode.chatHint,
        icon: option.icon
    })));
    const permissionOptions = $derived(PERMISSION_OPTIONS.map((option) => ({
        value: option.mode,
        label: t.panel.permissions[option.mode],
        description: option.mode === 'ask' ? t.panel.permissions.askHint : t.panel.permissions.autoAllHint,
        icon: option.icon,
        danger: option.mode === 'autoAll'
    })));
    /** The current tab: Nova may use it (the default), it is private, or Nova cannot use the page at all. */
    const tabValue = $derived(!currentTab.usable ? 'unusable' : currentTab.allowed ? 'allowed' : 'private');
    /**
     * Shows the chips next to the model as icons only while their names (or the model's) would be
     * cut off: measured on every resize and change, so it works for any language and model name.
     * Their names stay in their tooltips and for screen readers.
     */
    function fitChips(node: HTMLElement) {
        const cut = () => [...node.querySelectorAll<HTMLElement>('.choice-label, .model-label')]
            .some((label) => label.scrollWidth > label.clientWidth + 1);
        const fit = () => {
            // Measured with the names shown, in one go, so nothing flickers.
            node.classList.remove('compact');
            if (cut()) node.classList.add('compact');
        };
        const resize = new ResizeObserver(fit);
        const change = new MutationObserver(fit);
        resize.observe(node);
        change.observe(node, { childList: true, subtree: true, characterData: true });
        fit();
        return { destroy: () => { resize.disconnect(); change.disconnect(); } };
    }

    // Short labels: the chip sits in the toolbar; the menu says the rest.
    const tabOptions = $derived([
        { value: 'allowed' as const, label: t.panel.tab.short.allowed, long: t.panel.tab.allowed, description: t.panel.tab.allowedHint(currentTab.host), icon: 'check-circle' as const, ok: true },
        { value: 'private' as const, label: t.panel.tab.short.private, long: t.panel.tab.private, description: t.panel.tab.privateHint(currentTab.host), icon: 'eye-slash' as const },
        ...(tabValue === 'unusable' ? [{ value: 'unusable' as const, label: t.panel.tab.short.unusable, long: t.panel.tab.unusable, description: t.panel.tab.unusableHint, icon: 'slash-circle' as const }] : [])
    ]);
    let textarea: HTMLTextAreaElement | undefined = $state();

    // Photos and documents for the next message, as Nova AI Desktop's composer takes them.
    let attachments = $state<Attachment[]>([]);
    /** Files still being read. */
    let reading = $state(0);
    let fileInput: HTMLInputElement | undefined = $state();
    /** Files are dragged over the panel: letting go adds them. */
    let dropping = $state(false);

    /** Adds files from the picker, a drop or a paste; what cannot be used is said and skipped. */
    async function addFiles(files: Iterable<File>) {
        if (disabled) return;
        for (const file of files) {
            const image = isImageFile(file);
            if (image && !vision) {
                onnotice?.(t.panel.attach.noVision);
                continue;
            }
            const count = attachments.filter((attachment) => attachment.kind === (image ? 'image' : 'document')).length;
            if (image ? count >= MAXIMUM_IMAGES : isDocumentFile(file) && count >= MAXIMUM_DOCUMENTS) {
                onnotice?.(image ? t.panel.attach.maxImages(MAXIMUM_IMAGES) : t.panel.attach.maxDocuments(MAXIMUM_DOCUMENTS));
                continue;
            }
            reading++;
            try {
                attachments = [...attachments, await readAttachment(file)];
            } catch (error) {
                onnotice?.(error instanceof Error ? error.message : String(error));
            } finally {
                reading--;
            }
        }
        textarea?.focus();
    }

    function removeAttachment(index: number) {
        attachments = attachments.filter((_, at) => at !== index);
        textarea?.focus();
    }

    const hasFiles = (event: DragEvent) => Boolean(event.dataTransfer?.types.includes('Files'));

    function onPaste(event: ClipboardEvent) {
        const files = [...(event.clipboardData?.files ?? [])];
        if (!files.length) return;
        event.preventDefault();
        void addFiles(files);
    }

    // While Nova works, sending queues the message as steering (nothing is interrupted).
    const canSend = $derived((Boolean(value.trim()) || attachments.length > 0) && !disabled && !reading);

    function send() {
        if (!canSend) return;
        onsend(value, attachments);
        value = '';
        attachments = [];
        resize();
    }

    const suggestions = $derived(matchShortcuts(value, shortcuts));
    let active = $state(0);
    $effect(() => {
        void suggestions.length;
        active = 0;
    });

    function pick(shortcut: Shortcut) {
        value = `/${shortcut.name} `;
        textarea?.focus();
    }

    // Dictation, as Nova AI Desktop's composer has it.
    const dictation = new Dictation(
        (audio) => ontranscribe ? ontranscribe(audio) : Promise.resolve(''),
        (dictated) => {
            const caret = document.activeElement === textarea ? textarea?.selectionStart : null;
            value = insertDictated(value, dictated, caret);
            void tick().then(() => textarea?.focus());
        },
        (message) => onnotice?.(message)
    );

    $effect(() => () => void dictation.cancel());

    /*
     * Holding Space dictates until it is let go; a short press still types a space. The space waits
     * for the key to come up, and goes in at once when the next key is pressed first (fast typing).
     */
    const holdToDictate = 350;
    let spaceTimer: ReturnType<typeof setTimeout> | undefined;
    let dictatingBySpace = false;

    function typeSpace() {
        clearTimeout(spaceTimer);
        spaceTimer = undefined;
        // Like a typed key: the input event updates `value`, and Undo takes it back.
        document.execCommand('insertText', false, ' ');
    }

    function holdingSpace(event: KeyboardEvent) {
        if (spaceTimer && event.key !== ' ') typeSpace();
        if (event.key !== ' ' || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return false;
        // Key repeats while it is held.
        if (spaceTimer || dictatingBySpace) return true;
        if (event.repeat || event.shiftKey || !canDictate || dictation.active) return false;
        spaceTimer = setTimeout(() => {
            spaceTimer = undefined;
            dictatingBySpace = true;
            void dictation.start();
        }, holdToDictate);
        return true;
    }

    function releaseSpace(event?: KeyboardEvent) {
        if (event && event.key !== ' ') return;
        if (spaceTimer && event) typeSpace();
        else if (spaceTimer) {
            clearTimeout(spaceTimer);
            spaceTimer = undefined;
        } else if (dictatingBySpace) {
            dictatingBySpace = false;
            void dictation.stop();
        }
    }

    function onKeydown(event: KeyboardEvent) {
        if (holdingSpace(event)) {
            event.preventDefault();
            return;
        }
        if (event.key === 'Escape' && dictation.status === 'recording') {
            event.preventDefault();
            void dictation.cancel();
            return;
        }
        if (suggestions.length && !event.isComposing) {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                active = (active + (event.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length;
                return;
            }
            // Tab always completes; Enter completes unless the whole name is already typed.
            if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey && value.trim() !== `/${suggestions[active].name}`)) {
                event.preventDefault();
                pick(suggestions[active]);
                return;
            }
            if (event.key === 'Escape') {
                event.preventDefault();
                value = '';
                return;
            }
        }
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
            event.preventDefault();
            send();
        }
    }

    function resize() {
        if (!textarea) return;
        textarea.style.height = 'auto';
        const max = window.innerHeight / 3;
        textarea.style.height = `${Math.min(textarea.scrollHeight, max)}px`;
        // scrollHeight rounds, so sub-pixel content shows a stray scrollbar; only scroll once capped.
        textarea.style.overflowY = textarea.scrollHeight > max ? 'auto' : 'hidden';
    }

    $effect(() => {
        void value;
        resize();
    });

    $effect(() => {
        textarea?.focus();
    });
</script>

<!-- Esc discards the recording wherever the focus is, e.g. on the button that started it. -->
<svelte:window
        ondragover={(event) => {
            if (!hasFiles(event)) return;
            // Otherwise the browser opens the dropped file in place of the panel.
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
            dropping = !disabled;
        }}
        ondragleave={(event) => {
            if (!event.relatedTarget) dropping = false;
        }}
        ondrop={(event) => {
            if (!hasFiles(event)) return;
            event.preventDefault();
            dropping = false;
            void addFiles(event.dataTransfer?.files ?? []);
        }}
        onkeydown={(event) => {
            if (event.key !== 'Escape' || event.defaultPrevented || dictation.status !== 'recording') return;
            event.preventDefault();
            void dictation.cancel();
        }}
/>

<div class="composer-wrap">
    {#if suggestions.length}
        <ul class="suggest" role="listbox" aria-label={t.panel.composer.shortcuts}>
            {#each suggestions as shortcut, index (shortcut.id)}
                <li role="option" aria-selected={index === active}>
                    <button type="button" class:active={index === active} onmousedown={(event) => { event.preventDefault(); pick(shortcut); }}>
                        <Icon icon="lightning-charge" />
                        <span class="name">/{shortcut.name}</span>
                        <span class="prompt">{shortcut.prompt}</span>
                    </button>
                </li>
            {/each}
        </ul>
    {/if}
    {#if queue.length}
        <section class="queue">
            <p class="heading"><Icon icon="hourglass-split" />{t.panel.queue.heading}</p>
            <ul aria-label={t.panel.queue.label}>
                {#each queue as item (item.id)}
                    {@const files = item.attachments?.map((attachment) => attachment.name).join(', ')}
                    <li>
                        <span class="queue-text" title={[item.text, files].filter(Boolean).join('\n')}>{#if files}<Icon icon="paperclip" />{/if}{item.text || files}</span>
                        <Tip label={item.mode === 'steer' ? t.panel.queue.steer : t.panel.queue.queued} detail={files ? t.panel.attach.cannotSteer : item.mode === 'steer' ? t.panel.queue.steerHint : t.panel.queue.queuedHint}>
                            <button
                                    class="mode"
                                    class:steer={item.mode === 'steer'}
                                    type="button"
                                    disabled={Boolean(files)}
                                    onclick={() => onqueuemode(item.id, item.mode === 'steer' ? 'queue' : 'steer')}
                            >
                                <Icon icon={item.mode === 'steer' ? 'reply' : 'clock'} />{item.mode === 'steer' ? t.panel.queue.steer : t.panel.queue.queued}
                            </button>
                        </Tip>
                        {#if !running || (item.mode === 'queue' && !files)}
                            <Tip label={running ? t.panel.queue.steerNow : t.panel.queue.sendNow} detail={running ? t.panel.queue.steerNowHint : t.panel.queue.sendNowHint}>
                                <button class="queue-action" type="button" aria-label={t.panel.queue.sendNow} onclick={() => onqueuesendnow(item.id)}><Icon icon="send" /></button>
                            </Tip>
                        {/if}
                        <Tip label={t.panel.queue.remove}>
                            <button class="queue-action" type="button" aria-label={t.panel.queue.remove} onclick={() => onqueueremove(item.id)}><Icon icon="x-lg" /></button>
                        </Tip>
                    </li>
                {/each}
            </ul>
        </section>
    {/if}
    <div class="composer-shell" class:running>
    <form class="composer" class:dropping onsubmit={(event) => { event.preventDefault(); send(); }}>
        {#if dropping}<p class="drop-hint" aria-hidden="true"><Icon icon="paperclip" />{t.panel.attach.drop}</p>{/if}
        {#if attachments.length || reading}
            <ul class="attachments" aria-label={t.panel.attach.label}>
                {#each attachments as attachment, index (attachment)}
                    <li class:image={attachment.kind === 'image'}>
                        {#if attachment.kind === 'image'}
                            <button class="thumb" type="button" aria-label={t.panel.attach.open(attachment.name)} onclick={() => openImage(attachment.url, attachment.name)}>
                                <img src={attachment.url} alt="" />
                            </button>
                        {:else}
                            <Tip label={attachment.name} detail={attachment.truncated ? t.panel.attach.truncated : undefined}>
                                <span class="file"><Icon icon={attachment.name.toLowerCase().endsWith('.pdf') ? 'file-earmark-pdf' : attachment.name.toLowerCase().endsWith('.docx') ? 'file-earmark-word' : 'file-earmark-text'} /><span class="file-name">{attachment.name}</span></span>
                            </Tip>
                        {/if}
                        <button class="remove" type="button" aria-label={t.panel.attach.remove(attachment.name)} onclick={() => removeAttachment(index)}><Icon icon="x" /></button>
                    </li>
                {/each}
                {#if reading}<li class="reading" role="status"><Icon icon="hourglass-split" />{t.panel.attach.reading}</li>{/if}
            </ul>
        {/if}
        <input bind:this={fileInput} class="file-input" type="file" multiple accept={ACCEPT} tabindex="-1" aria-hidden="true"
               onchange={(event) => { const input = event.currentTarget; void addFiles([...(input.files ?? [])]).finally(() => (input.value = '')); }} />
        <textarea
                bind:this={textarea}
                bind:value
                oninput={resize}
                onkeydown={onKeydown}
                onkeyup={releaseSpace}
                onpaste={onPaste}
                onblur={() => releaseSpace()}
                rows="1"
                disabled={disabled}
                placeholder={disabled ? t.panel.composer.connectFirst : asking ? t.panel.composer.answer : running ? t.panel.composer.steer : browsing ? t.panel.composer.browser : t.panel.composer.chat}
                aria-label={t.panel.composer.message}
        ></textarea>

        <div class="toolbar">
            <!-- One line, as Nova AI Desktop: options, the model, and only what differs from the usual. -->
            <div class="start" use:fitChips>
                <ComposerMenu {chatMode} {onchatmode} {approvalMode} {onapprovalmode} {currentTab} {usage} {vision} onattach={disabled ? undefined : () => fileInput?.click()} />
                <ModelMenu {models} {modelId} {effort} {chatMode} {onmodel} {oneffort} />
                {#if browsing}
                    {#if currentTab.tab}
                        <ChoiceMenu name={t.panel.tab.name} title={t.panel.tab.title} options={tabOptions} value={tabValue} disabled={tabValue === 'unusable'}
                                    onchange={(next) => void currentTab.setAllowed(next === 'allowed')} />
                    {/if}
                    {#if approvalMode === 'autoAll'}
                        <ChoiceMenu name={t.panel.permissions.name} title={t.panel.permissions.title} options={permissionOptions} value={approvalMode} onchange={onapprovalmode} />
                    {/if}
                {:else}
                    <ChoiceMenu name={t.panel.mode.name} title={t.panel.mode.title} options={modeOptions} value={chatMode} onchange={onchatmode} />
                {/if}
            </div>

            <div class="end">
                {#if canDictate}
                    {#if dictation.status === 'recording'}
                        <span class="recording" role="status" aria-label={t.panel.dictation.recording}>
                            <DictationWave level={dictation.level} />{clock(dictation.seconds)}
                        </span>
                        <Tip label={t.panel.dictation.discardEsc}>
                            <button class="icon-button" type="button" aria-label={t.panel.dictation.discard} onclick={() => dictation.cancel()}>
                                <Icon icon="x-lg" />
                            </button>
                        </Tip>
                        <Tip label={t.panel.dictation.stopHint}>
                            <button class="icon-button confirm" type="button" aria-label={t.panel.dictation.stop} onclick={() => dictation.stop()}>
                                <Icon icon="check-lg" />
                            </button>
                        </Tip>
                    {:else}
                        <Tip label={dictation.status === 'transcribing' ? t.panel.dictation.transcribing : t.panel.dictation.dictate} detail={dictation.status === 'transcribing' ? undefined : t.panel.dictation.space}>
                            <button class="icon-button" type="button" aria-label={t.panel.dictation.dictate} disabled={dictation.active} onclick={() => dictation.start()}>
                                <Icon icon={dictation.active ? 'hourglass-split' : 'mic'} />
                            </button>
                        </Tip>
                    {/if}
                {/if}
                {#if running}
                    {#if canSend}
                        <Tip label={asking ? t.panel.composer.answerHint : t.panel.composer.steerHint} detail={asking ? t.panel.composer.answerDetail : t.panel.composer.steerDetail}>
                            <button class="send" type="submit" aria-label={asking ? t.panel.composer.answerButton : t.panel.composer.steerButton}>
                                <Icon icon="arrow-up" />
                            </button>
                        </Tip>
                    {/if}
                    <Tip label={t.panel.composer.stop} detail={t.panel.composer.stopDetail}>
                        <button class="send stop" type="button" aria-label={t.panel.composer.stop} onclick={onstop}>
                            <Icon icon="stop-fill" />
                        </button>
                    </Tip>
                {:else}
                    <Tip label={t.panel.composer.sendHint} detail={t.panel.composer.sendDetail}>
                        <button class="send" type="submit" aria-label={t.panel.composer.send} disabled={!canSend}>
                            <Icon icon="arrow-up" />
                        </button>
                    </Tip>
                {/if}
            </div>
        </div>
    </form>
    </div>
</div>

<style lang="scss">
  /*
   * The halo while Nova works, as in Nova AI Desktop: a soft glow and a slowly turning ring of the
   * brand colours, blurred behind the box. Each layer is a rounded glow just larger than the box
   * inside a wide transparent border, so the blur stays round instead of being clipped.
   */
  @property --composer-halo-angle {
    syntax: '<angle>';
    inherits: false;
    initial-value: 0deg;
  }

  .composer-wrap {
    animation: nova-chatbar-enter 0.45s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .composer-shell {
    position: relative;
    isolation: isolate;
    width: 100%;

    &::before,
    &::after {
      content: '';
      position: absolute;
      inset: -3.5rem;
      z-index: 0;
      border: 3rem solid transparent;
      border-radius: 5.6rem;
      background-clip: padding-box;
      opacity: 0;
      transform: scale(0.92);
      pointer-events: none;
      transition: opacity 0.42s ease, transform 0.42s ease;
    }

    &::before {
      background: color-mix(in srgb, var(--color-primary) 30%, transparent) padding-box;
      filter: blur(18px);
    }

    &::after {
      background: conic-gradient(
          from var(--composer-halo-angle),
          color-mix(in srgb, var(--color-primary) 0%, transparent) 0deg,
          color-mix(in srgb, var(--color-primary) 72%, transparent) 55deg,
          color-mix(in srgb, var(--color-info) 52%, transparent) 145deg,
          color-mix(in srgb, var(--color-secondary) 40%, transparent) 220deg,
          color-mix(in srgb, var(--color-primary) 72%, transparent) 300deg,
          color-mix(in srgb, var(--color-primary) 0%, transparent) 360deg
      ) padding-box;
      filter: blur(16px);
      animation: composer-halo 5s linear infinite paused;
    }

    &.running::before {
      opacity: 0.9;
      transform: scale(1);
    }

    &.running::after {
      opacity: 0.85;
      transform: scale(1);
      animation-play-state: running;
    }

    .composer {
      position: relative;
      z-index: 1;
    }
  }

  @keyframes composer-halo {
    to {
      --composer-halo-angle: 360deg;
    }
  }

  .composer {
    display: grid;
    gap: 0.5rem;
    padding: 0.7rem 0.7rem 0.55rem;
    border: 1px solid var(--color-border-primary);
    border-radius: 1.4rem;
    background: var(--color-background-secondary);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.12);
    transition: border-color 0.2s ease, box-shadow 0.2s ease;

    &:focus-within {
      border-color: color-mix(in srgb, var(--color-primary) 45%, var(--color-border-primary));
    }
  }

  textarea {
    width: 100%;
    min-height: 1.6rem;
    padding: 0.15rem 0.35rem;
    border: 0;
    outline: 0;
    resize: none;
    background: transparent;
    color: var(--color-text-primary);
    font: inherit;
    line-height: 1.5;

    &::placeholder {
      color: var(--color-text-muted);
    }
  }

  /* One line: the start gives way (the model's name gets an ellipsis), send and stop stay put. */
  .toolbar {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 0;
  }

  .start {
    display: flex;
    flex: 1 1 0;
    align-items: center;
    gap: 0.35rem;
    min-width: 0;
  }

  /* Narrow (see fitChips): the chips next to the model show only their icon; the model keeps its name. */
  .start:global(.compact) :global(.choice-label),
  .start:global(.compact) :global(.choice-caret) {
    display: none;
  }

  .end {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.35rem;
    margin-left: auto;
  }

  /* Round, in the brand colour while there is something to send (Nova AI Desktop's send). */
  .send {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--color-primary);
    color: var(--color-primary-contrast);
    font-size: 1rem;
    cursor: pointer;
    transition: background-color 0.15s ease, opacity 0.15s ease, transform 0.15s ease;

    &:hover:not(:disabled) {
      background: color-mix(in srgb, var(--color-primary) 88%, var(--color-background-primary));
    }

    &:active:not(:disabled) {
      transform: scale(0.94);
    }

    &:disabled {
      background: var(--color-background-tertiary);
      color: var(--color-text-muted);
      cursor: default;
    }

    &.stop {
      background: var(--color-text-primary);
      color: var(--color-background-secondary);

      &:hover {
        background: color-mix(in srgb, var(--color-text-primary) 85%, transparent);
      }
    }
  }

  .composer {
    position: relative;

    &.dropping {
      border-color: var(--color-primary);
      border-style: dashed;
    }
  }

  /* While files are dragged over the panel. */
  .drop-hint {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    margin: 0;
    border-radius: inherit;
    background: color-mix(in srgb, var(--color-background-secondary) 88%, transparent);
    color: var(--color-text-primary);
    font-size: 0.85rem;
    pointer-events: none;
  }

  .file-input {
    display: none;
  }

  /* What goes with the next message: thumbnails for photos, chips for documents. */
  .attachments {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      position: relative;
      display: flex;
      align-items: center;
      min-width: 0;
      max-width: 100%;
    }

    .thumb {
      display: block;
      width: 3.25rem;
      height: 3.25rem;
      padding: 0;
      overflow: hidden;
      border: 1px solid var(--color-border-primary);
      border-radius: 0.6rem;
      background: var(--color-background-tertiary);
      cursor: zoom-in;

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
    }

    .file {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      max-width: 14rem;
      height: 2rem;
      padding: 0 1.6rem 0 0.6rem;
      border: 1px solid var(--color-border-primary);
      border-radius: 0.6rem;
      background: var(--color-background-tertiary);
      font-size: 0.8rem;
    }

    .file-name {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .remove {
      position: absolute;
      top: 50%;
      right: 0.3rem;
      display: grid;
      place-items: center;
      width: 1.1rem;
      height: 1.1rem;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: color-mix(in srgb, var(--color-text-primary) 12%, transparent);
      color: var(--color-text-primary);
      font-size: 0.8rem;
      transform: translateY(-50%);
      cursor: pointer;

      &:hover {
        background: color-mix(in srgb, var(--color-text-primary) 22%, transparent);
      }
    }

    /* On a photo: a small round button on its corner. */
    .image .remove {
      top: -0.35rem;
      right: -0.35rem;
      border: 1px solid var(--color-border-primary);
      background: var(--color-background-secondary);
      transform: none;
    }

    .reading {
      gap: 0.35rem;
      color: var(--color-text-muted);
      font-size: 0.8rem;
    }
  }

  /* Dictation: the microphone, and while recording the wave, the time, discard and done. */
  .recording {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--color-text-secondary);
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
  }

  .icon-button {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 1rem;
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease;

    &:hover:not(:disabled) {
      background: color-mix(in srgb, var(--color-text-primary) 7%, transparent);
      color: var(--color-text-primary);
    }

    &:disabled {
      color: var(--color-text-muted);
      cursor: default;
    }

    &.confirm {
      background: var(--color-primary);
      color: var(--color-primary-contrast);

      &:hover {
        background: color-mix(in srgb, var(--color-primary) 88%, var(--color-background-primary));
        color: var(--color-primary-contrast);
      }
    }
  }

  /* Saved prompts while typing /name, as Nova AI Desktop's slash commands. */
  .suggest {
    display: grid;
    max-height: 16rem;
    margin: 0 0 0.5rem;
    padding: 0.3rem;
    overflow: hidden auto;
    list-style: none;
    border: 1px solid var(--color-border-primary);
    border-radius: 1rem;
    background: var(--color-background-secondary);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.12);

    button {
      display: flex;
      align-items: baseline;
      gap: 0.6rem;
      width: 100%;
      padding: 0.45rem 0.65rem;
      border: 0;
      border-radius: 0.7rem;
      background: transparent;
      color: var(--color-text-primary);
      font: inherit;
      font-size: 0.85rem;
      text-align: left;
      cursor: pointer;

      &.active,
      &:hover {
        background: var(--color-background-tertiary);
      }

      > :global(.icon) {
        flex: none;
        align-self: center;
      }
    }

    .name {
      flex: none;
      font-weight: 600;
    }

    .prompt {
      min-width: 0;
      overflow: hidden;
      color: var(--color-text-muted);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  /* Messages typed while Nova works, as Nova AI Desktop's queue above the box. */
  .queue {
    display: grid;
    gap: 0.35rem;
    margin: 0 0 0.5rem;
    padding: 0.55rem 0.7rem;
    border: 1px solid var(--color-border-primary);
    border-radius: 0.9rem;
    background: var(--color-background-secondary);
    font-size: 0.85rem;

    .heading {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      color: var(--color-text-muted);
      font-size: 0.75rem;
    }

    ul {
      display: grid;
      gap: 0.25rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      min-width: 0;
    }
  }

  .queue-text {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .queue .mode {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 0.3rem;
    padding: 0.1rem 0.5rem;
    border: 1px solid var(--color-border-primary);
    border-radius: 0.5rem;
    background: transparent;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 0.75rem;
    cursor: pointer;

    &.steer {
      border-color: color-mix(in srgb, var(--color-primary) 50%, var(--color-border-primary));
      background: color-mix(in srgb, var(--color-primary) 18%, transparent);
      color: var(--color-text-primary);
    }
  }

  .queue-action {
    display: grid;
    flex: none;
    place-items: center;
    width: 1.6rem;
    height: 1.6rem;
    padding: 0;
    border: 0;
    border-radius: 0.4rem;
    background: none;
    color: var(--color-text-muted);
    font-size: 0.8rem;
    cursor: pointer;

    &:hover {
      background: color-mix(in srgb, var(--color-text-primary) 7%, transparent);
      color: var(--color-text-primary);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .composer-wrap,
    .composer-shell::after {
      animation: none;
    }
  }

  /* High contrast: no glow; a dashed border shows that Nova is working instead. */
  @media (prefers-contrast: more), (forced-colors: active) {
    .composer-shell::before,
    .composer-shell::after {
      display: none;
    }

    .running .composer {
      border-style: dashed;
      border-width: 2px;
      box-shadow: none;
    }
  }
</style>

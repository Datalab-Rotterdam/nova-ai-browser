<script lang="ts">
    import { onDestroy, tick } from 'svelte';
    import { fade, type TransitionConfig } from 'svelte/transition';
    import { cubicInOut, quintOut } from 'svelte/easing';
    import Button from '$lib/client-lib/components/actions/Button.svelte';
    import Icon from '$lib/client-lib/components/icons/Icon.svelte';
    import { applyLanguage, t } from '$lib/i18n/index.svelte';
    import markUrl from '../assets/nova-mark.svg?url';
    import { connectPanel } from '../lib/bridge';
    import { CurrentTab } from './currentTab.svelte';
    import { DEV_TOOLS } from '../lib/build';
    import { DEFAULT_SETTINGS, loadSettings, onSettingsChanged, saveSettings, type Settings as SettingsData } from '../lib/settings';
    import { ChatSession } from './chat.svelte';
    import Composer from './components/Composer.svelte';
    import StreamingMarkdown from './components/StreamingMarkdown.svelte';
    import PermissionCard from './components/PermissionCard.svelte';
    import ScrollIndicator from './components/ScrollIndicator.svelte';
    import QuestionCard from './components/QuestionCard.svelte';
    import StepGroup from './components/StepGroup.svelte';
    import ThinkingStep from './components/ThinkingStep.svelte';
    import TodoStrip from './components/TodoStrip.svelte';
    import { expandShortcut, promptOf, type Shortcut } from '@datalabrotterdam/nova-ai-browser-protocol';
    import { loadShortcuts, onShortcutsChanged } from '../lib/shortcuts';
    import ToolCard from './components/ToolCard.svelte';
    import ImageViewer from './components/ImageViewer.svelte';
    import { openImage } from './viewer.svelte';
    import { fileIcon, type Attachment } from './attachments';
    import ToolTester from './components/ToolTester.svelte';
    import ChatsView from './views/ChatsView.svelte';
    import ConnectView from './views/ConnectView.svelte';
    import WelcomeView from './views/WelcomeView.svelte';
    import { groupItems, isStepActive } from './steps';
    import { PENDING_TASK, PENDING_TASK_MS, updateHandoff, type PendingTask } from '../lib/handoff';

    type View = 'chat' | 'chats' | 'tools';

    const chat = new ChatSession();
    /** The tab the user looks at; Nova may use it unless the user keeps it private. */
    const currentTab = new CurrentTab();
    const stopCurrentTab = currentTab.start();
    let settings = $state<SettingsData>(DEFAULT_SETTINGS);
    let loaded = $state(false);
    let view = $state<View>('chat');
    let connecting = $state(false);
    let showConnect = $state(false);

    /** 1 going forward (welcome to connect), -1 going back: which way the pages slide. */
    let direction = 1;
    function goConnect(next: boolean) {
        direction = next ? 1 : -1;
        showConnect = next;
    }

    /**
     * A page sliding in from the side it comes from while the other slides out the other way,
     * both fading, so the two read as one movement. Reads `direction` when it starts.
     */
    function slide(_node: Element, { incoming }: { incoming: boolean }): TransitionConfig {
        const offset = 32 * (incoming ? direction : -direction);
        return {
            duration: incoming ? 420 : 260,
            easing: quintOut,
            css: (t) => `opacity: ${t}; transform: translateX(${(1 - t) * offset}px)`
        };
    }
    /*
     * Messages glide in and out of the thread. Only one by one: opening a saved chat or starting a
     * new one swaps the whole thread at once, without animating every message (`shownChat` is the
     * chat on screen, updated just after a switch).
     */
    let shownChat = '';
    $effect(() => {
        const id = chat.id;
        setTimeout(() => (shownChat = id), 0);
    });
    const still = () => chat.id !== shownChat || matchMedia('(prefers-reduced-motion: reduce)').matches;

    /** In: rises a little and fades in; the user's own message grows from its corner, like a sent bubble. */
    function enter(_node: Element, { user }: { user: boolean }): TransitionConfig {
        if (still()) return { duration: 0 };
        return {
            duration: user ? 380 : 320,
            easing: quintOut,
            css: (t, u) => user
                ? `opacity: ${t}; transform: translateY(${u * 12}px) scale(${0.96 + 0.04 * t}); transform-origin: 100% 100%`
                : `opacity: ${t}; transform: translateY(${u * 8}px)`
        };
    }

    /** Out: fades while the space it took closes, gap included, so what follows slides up instead of jumping. */
    function leave(node: Element): TransitionConfig {
        if (still()) return { duration: 0 };
        const height = (node as HTMLElement).offsetHeight;
        const gap = node.parentElement ? parseFloat(getComputedStyle(node.parentElement).rowGap) || 0 : 0;
        return {
            duration: 280,
            easing: cubicInOut,
            css: (t, u) => `opacity: ${t}; height: ${t * height}px; margin-bottom: ${-u * gap}px; overflow: hidden; transform: translateY(${-u * 4}px)`
        };
    }

    let connectError = $state<string | undefined>();
    let input = $state('');
    let scroller: HTMLElement | null = $state(null);
    /** Whether the thread follows new content; off once the user scrolls up to read. */
    let following = $state(true);
    let toast = $state<string | undefined>();

    const signedIn = $derived(Boolean(settings.apiKey));
    const vision = $derived(chat.visionFor(settings));
    const modelName = $derived(chat.models.find((m) => m.id === settings.model)?.name ?? settings.model);
    const lastIsUser = $derived(chat.items[chat.items.length - 1]?.kind === 'user');
    /** Nova works, but nothing on screen shows it: no step running and no text flowing in. */
    const quietlyWorking = $derived.by(() => {
        const last = chat.items[chat.items.length - 1];
        if (!chat.running || chat.question || !last) return chat.running && !chat.question;
        if (last.kind === 'tool' || last.kind === 'thinking') return !isStepActive(last);
        return !(last.kind === 'assistant' && last.text.trim());
    });
    /** The conversation with consecutive thinking and tool steps folded into groups. */
    const entries = $derived(groupItems(chat.items));

    let shortcuts = $state<Shortcut[]>([]);
    void loadShortcuts().then((list) => (shortcuts = list));
    const stopShortcuts = onShortcutsChanged((list) => (shortcuts = list));

    /** A scheduled or manual task window opens this page with ?task=<shortcut id> and runs it at once. */
    const taskId = new URLSearchParams(location.search).get('task');

    async function runTask(id: string) {
        const shortcut = (await loadShortcuts()).find((candidate) => candidate.id === id);
        if (!shortcut) {
            chat.notify(t.panel.notices.shortcutGone, 'error');
            return;
        }
        await chat.send(promptOf(shortcut), settings);
        const answer = [...chat.items].reverse().find((item) => item.kind === 'assistant');
        await chrome.runtime.sendMessage({ type: 'task/done', name: shortcut.name, summary: answer?.kind === 'assistant' ? answer.text.trim() : '' }).catch(() => undefined);
    }

    /** The settings and the models are there: a handed-over task can start. */
    let modelsLoaded = () => {};
    const ready = new Promise<void>((resolve) => (modelsLoaded = resolve));

    void loadSettings().then(async (value) => {
        applyLanguage(value.language);
        settings = value;
        // A task starts a fresh chat; the panel otherwise reopens the last one.
        if (!taskId) await chat.restore().catch(() => undefined);
        loaded = true;
        await chat.loadModels(value);
        modelsLoaded();
        if (taskId && value.apiKey) await runTask(taskId);
    });
    const stopSettings = onSettingsChanged((next) => {
        applyLanguage(next.language);
        const reload = next.apiKey !== settings.apiKey || next.baseUrl !== settings.baseUrl;
        const signedOut = settings.apiKey && !next.apiKey;
        settings = next;
        chat.setReadOnly(next.readOnly);
        if (!next.developerTools && view === 'tools') view = 'chat';
        if (signedOut) {
            chat.newChat();
            view = 'chat';
        }
        if (reload) void chat.loadModels(next);
    });
    // A prompt from the right-click menu or the address bar: prefill the composer, never send it.
    async function takePendingPrompt() {
        const stored = (await chrome.storage.session.get('pendingPrompt')).pendingPrompt as { text: string; at: number } | undefined;
        if (!stored) return;
        await chrome.storage.session.remove('pendingPrompt');
        if (Date.now() - stored.at > 60_000) return;
        view = 'chat';
        input = input ? `${input}\n${stored.text}` : stored.text;
    }
    void takePendingPrompt();
    /**
     * A conversation another Nova app handed over (background/handoff.ts): Nova carries it on in
     * a new chat, in browser mode, while that app follows it. A later message from that app goes
     * into the same chat, also while Nova works on it (it steers Nova then). A new hand-over waits
     * until Nova is done with what it does now.
     */
    let handingOver = false;
    async function takeHandoff() {
        if (handingOver) return;
        handingOver = true;
        let stored: PendingTask | undefined;
        let windowId: number | undefined;
        try {
            stored = (await chrome.storage.session.get(PENDING_TASK))[PENDING_TASK] as PendingTask | undefined;
            if (!stored) return;
            windowId = (await chrome.windows.getCurrent()).id;
            // Meant for the panel of another window.
            if (stored.windowId !== undefined && stored.windowId !== windowId) return;
            await chrome.storage.session.remove(PENDING_TASK);
            if (Date.now() - stored.at > PENDING_TASK_MS) return;
        } finally {
            handingOver = false;
        }
        const task = stored;
        await ready;
        view = 'chat';
        const mode = settings.chatMode === 'chat' ? { ...settings, chatMode: 'browser' as const } : settings;
        const words = t.background.handoff;
        // Not connected: the task waits in the message box, and its app hears why.
        if (!settings.apiKey) {
            input = input ? `${input}\n${task.task}` : task.task;
            await updateHandoff(task.handoff, { status: 'unavailable' });
            return;
        }
        /** Runs the chat for the hand-over, which its app follows until Nova is done. */
        const carryOn = async (text: string) => {
            await updateHandoff(task.handoff, { status: 'running', sessionId: chat.id, windowId });
            follow();
            try {
                await chat.send(text, mode);
            } finally {
                await updateHandoff(task.handoff, { status: 'done' });
            }
        };
        if (task.sessionId && chat.id === task.sessionId) {
            if (chat.running) {
                await updateHandoff(task.handoff, { status: 'running', sessionId: chat.id, windowId });
                await chat.send(task.task, mode);
                return;
            }
            return carryOn(task.task);
        }
        if (chat.running) {
            chat.notify(words.busy(task.from));
            while (chat.running) await new Promise((resolve) => setTimeout(resolve, 500));
        }
        if (task.sessionId && (await chat.open(task.sessionId))) return carryOn(task.task);
        chat.newChat();
        await carryOn(words.prompt(task.from, task.task, task.context));
    }
    void takeHandoff();
    const onPending = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
        if (area === 'session' && changes.pendingPrompt?.newValue) void takePendingPrompt();
        if (area === 'session' && changes[PENDING_TASK]?.newValue) void takeHandoff();
    };
    chrome.storage.onChanged.addListener(onPending);
    const stopPort = connectPanel((event) => {
        chat.handleEvent(event);
        // Questions for the user must be visible, whatever page of the panel is open.
        if (event.type === 'permission/request') view = 'chat';
    });
    onDestroy(() => {
        stopSettings();
        stopShortcuts();
        stopPort();
        stopCurrentTab();
        chrome.storage.onChanged.removeListener(onPending);
    });

    // A question from Nova must be visible, whatever page of the panel is open.
    $effect(() => {
        if (chat.question) view = 'chat';
    });

    // Follow the answer as it flows in (which goes on after its last chunk) unless the user
    // scrolled up, as Nova AI Desktop does. It glides over a line or so; further, it jumps, so the
    // scroll events do not read as the user leaving the end.
    $effect(() => {
        const element = scroller;
        if (!element) return;
        const observer = new MutationObserver(() => {
            if (!following) return;
            const behind = element.scrollHeight - element.clientHeight - element.scrollTop;
            const glide = behind < 80 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (glide) element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
            else element.scrollTop = element.scrollHeight;
        });
        observer.observe(element, { childList: true, subtree: true, characterData: true });
        return () => observer.disconnect();
    });

    /** Back to the end of the thread, following it again: after sending, or opening another chat. */
    function follow() {
        following = true;
        void tick().then(() => {
            if (scroller) scroller.scrollTop = scroller.scrollHeight;
        });
    }

    async function copy(text: string) {
        try {
            await navigator.clipboard.writeText(text);
            flash(t.common.copied);
        } catch {
            flash(t.common.copyFailed);
        }
    }

    let signInError = $state<string | undefined>();

    async function signInWithNova() {
        connecting = true;
        connectError = undefined;
        const result = await chat.signInWithNova(settings);
        connecting = false;
        signInError = result ?? undefined;
        if (result === undefined) goConnect(false);
    }

    async function connect(apiKey: string) {
        signInError = undefined;
        connecting = true;
        connectError = await chat.connect(apiKey, settings);
        connecting = false;
        if (!connectError) goConnect(false);
    }

    /** The user message being edited, with its new text. */
    let editing = $state<{ id: number; text: string } | undefined>();

    /** Saves an edited message: everything after it goes, and Nova answers again from there. */
    async function saveEdit(item: Extract<(typeof chat.items)[number], { kind: 'user' }>) {
        const text = editing?.text.trim() ?? '';
        editing = undefined;
        if (!text && !item.attachments?.length) return;
        follow();
        if (settings.chatMode !== 'chat') await currentTab.share();
        await chat.edit(item, expandShortcut(text, shortcuts) ?? text, settings);
    }

    /** The last answer of the chat: it can be generated again. */
    const lastAnswerId = $derived.by(() => {
        const last = chat.items.findLast((item) => item.kind === 'assistant' || item.kind === 'user');
        return last?.kind === 'assistant' ? last.id : undefined;
    });

    /** Answers the last message again, with the model and settings chosen now. */
    async function regenerate() {
        follow();
        if (settings.chatMode !== 'chat') await currentTab.share();
        await chat.regenerate(settings);
    }

    /** Grows the edit box with its text, focuses it and puts the caret at the end. */
    function editBox(node: HTMLTextAreaElement) {
        const fit = () => {
            node.style.height = 'auto';
            node.style.height = `${Math.min(node.scrollHeight, window.innerHeight / 2)}px`;
        };
        fit();
        node.focus();
        node.setSelectionRange(node.value.length, node.value.length);
        node.addEventListener('input', fit);
        return { destroy: () => node.removeEventListener('input', fit) };
    }

    /** Sends from the composer. In browser mode the tab the user looks at joins Nova's group first, unless kept private. */
    async function sendMessage(text: string, attachments: Attachment[] = []) {
        follow();
        if (settings.chatMode !== 'chat') await currentTab.share();
        await chat.send(expandShortcut(text, shortcuts) ?? text, settings, attachments);
    }

    async function openChat(id: string) {
        if (id === chat.id || await chat.open(id)) {
            view = 'chat';
            follow();
        }
    }

    function flash(text: string) {
        toast = text;
        setTimeout(() => (toast = undefined), 2500);
    }

    function toggle(next: View) {
        view = view === next ? 'chat' : next;
    }

    const browsing = $derived(settings.chatMode !== 'chat');
    const EXAMPLES = $derived(browsing ? t.panel.browserExamples : t.panel.chatExamples);
</script>

{#snippet replyHeader(live: boolean)}
    <div class="reply-header">
        <Icon icon="stars" />
        <span class="reply-model">{modelName || 'Nova AI'}</span>
        {#if live}<span class="live-dot" aria-label={t.panel.workingLabel}></span>{/if}
    </div>
{/snippet}

{#if !loaded}
    <div class="loader" aria-busy="true"></div>
{:else if !signedIn}
    <div class="stage">
        {#if showConnect}
            <div class="scene" in:slide={{ incoming: true }} out:slide={{ incoming: false }}>
                <ConnectView busy={connecting} error={connectError} {signInError} onConnect={connect} onSignIn={signInWithNova} onBack={() => goConnect(false)} />
            </div>
        {:else}
            <div class="scene" in:slide={{ incoming: true }} out:slide={{ incoming: false }}>
                <WelcomeView onGetStarted={() => goConnect(true)} />
            </div>
        {/if}
    </div>
{:else}
    <section class="chat" in:fade={{ duration: 300 }}>
        <header>
            {#if view === 'tools'}
                <button class="nova-icon-button back" title={t.common.back} aria-label={t.common.back} onclick={() => (view = 'chat')}><Icon icon="arrow-left" /></button>
            {/if}
            <span class="nova-mark header-mark" style:--mark-url={`url("${markUrl}")`} aria-hidden="true"></span>
            <span class="title">{view === 'tools' ? t.panel.header.toolTester : view === 'chats' ? t.panel.header.chats : t.panel.header.nova}</span>
            {#if view === 'chat'}
                <button class="nova-icon-button" title={t.panel.header.newChat} aria-label={t.panel.header.newChat} disabled={!chat.items.length} onclick={() => { chat.newChat(); follow(); }}><Icon icon="pencil-square" /></button>
            {/if}
            <button class="nova-icon-button" title={t.panel.header.chats} aria-label={t.panel.header.chats} aria-pressed={view === 'chats'} onclick={() => toggle('chats')}><Icon icon="clock-history" /></button>
            {#if DEV_TOOLS && settings.developerTools}
                <button class="nova-icon-button" title={t.panel.header.toolTester} aria-label={t.panel.header.toolTester} aria-pressed={view === 'tools'} onclick={() => toggle('tools')}><Icon icon="tools" /></button>
            {/if}
            <button class="nova-icon-button" title={t.panel.header.settings} aria-label={t.panel.header.settings} onclick={() => void chrome.runtime.openOptionsPage()}><Icon icon="gear" /></button>
        </header>

        {#if view === 'chats'}
            <div class="page">
                <ChatsView currentId={chat.id} running={chat.running} onopen={(id) => void openChat(id)}
                           ondeleted={(id) => { if (id === chat.id) chat.newChat(); }} />
            </div>
        {:else if DEV_TOOLS && settings.developerTools && view === 'tools'}
            <div class="page"><ToolTester /></div>
        {:else}
            <div class="thread-wrap">
                <div class="items" bind:this={scroller} role="log" aria-label={t.panel.conversation}
                     onscroll={() => { if (scroller) following = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 80; }}>
                    <div class="content" aria-live="polite">
                        {#if !chat.items.length}
                            <div class="empty">
                                <span class="nova-mark empty-mark" style:--mark-url={`url("${markUrl}")`} aria-hidden="true"></span>
                                <h1>
                                    {#each t.panel.greeting as word, i (i)}
                                        <span class="mask"><span class="word" style:animation-delay="{0.1 + i * 0.12}s">{word}</span></span>
                                    {/each}
                                </h1>
                                <p class="fade">{browsing
                                    ? t.panel.browserIntro
                                    : t.panel.chatIntro}</p>
                                <div class="examples">
                                    {#each EXAMPLES as example (example.label)}
                                        <Button size="sm" title={example.prompt} onclick={() => (input = example.prompt)}>
                                            {example.label}<Icon icon="arrow-up-right" margin="left" />
                                        </Button>
                                    {/each}
                                </div>
                            </div>
                        {/if}

                        {#each entries as entry, position (entry.kind === 'group' ? entry.id : entry.item.id)}
                            {@const at = entry.kind === 'group' ? entry.first : entry.index}
                            {#if at > 0 && chat.items[at - 1].kind === 'user' && (entry.kind === 'group' || entry.item.kind !== 'user')}
                                <!-- No intro: while Nova starts, the same header already stood here, under the message. -->
                                <div out:leave|global>{@render replyHeader(chat.running && position === entries.length - 1)}</div>
                            {/if}

                            <div class="entry" in:enter={{ user: entry.kind === 'item' && entry.item.kind === 'user' }} out:leave>
                            {#if entry.kind === 'group'}
                                <StepGroup group={entry} running={chat.running && entry.steps.some(isStepActive)} />
                            {:else}
                                {@const item = entry.item}
                                {#if item.kind === 'user'}
                                    <div class="user-row" class:editing={editing?.id === item.id}>
                                        {#if editing?.id === item.id}
                                            <!-- As Nova AI Desktop's message edit: the bubble becomes a box with Cancel and Save. -->
                                            <form class="edit" onsubmit={(event) => { event.preventDefault(); void saveEdit(item); }}>
                                                <textarea
                                                        bind:value={editing.text}
                                                        use:editBox
                                                        rows="1"
                                                        aria-label={t.panel.edit.label}
                                                        onkeydown={(event) => {
                                                            if (event.key === 'Escape') {
                                                                event.preventDefault();
                                                                editing = undefined;
                                                            } else if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
                                                                event.preventDefault();
                                                                void saveEdit(item);
                                                            }
                                                        }}
                                                ></textarea>
                                                <p class="edit-hint"><Icon icon="info-circle" />{t.panel.edit.hint}</p>
                                                <div class="edit-actions">
                                                    <Button size="sm" transparent onclick={() => (editing = undefined)}>{t.common.cancel}</Button>
                                                    <Button size="sm" variant="primary" type="submit" disabled={!editing.text.trim() && !item.attachments?.length}>{t.panel.edit.save}</Button>
                                                </div>
                                            </form>
                                        {:else}
                                            <div class="user" class:steered={item.steered}>
                                                {#if item.steered}<span class="steered-label"><Icon icon="reply" />{t.panel.steered}</span>{/if}
                                                {#if item.attachments?.length}
                                                    <ul class="sent-files" aria-label={t.panel.attach.label}>
                                                        {#each item.attachments as attachment, index (index)}
                                                            <li>
                                                                {#if attachment.kind === 'image'}
                                                                    <button class="sent-image" type="button" aria-label={t.panel.attach.open(attachment.name)} onclick={() => openImage(attachment.url, attachment.name)}>
                                                                        <img src={attachment.url} alt={attachment.name} />
                                                                    </button>
                                                                {:else}
                                                                    <span class="sent-file" title={attachment.truncated ? `${attachment.name} · ${t.panel.attach.truncated}` : attachment.name}>
                                                                        <Icon icon={fileIcon(attachment.name)} /><span>{attachment.name}</span>
                                                                    </span>
                                                                {/if}
                                                            </li>
                                                        {/each}
                                                    </ul>
                                                {/if}
                                                {#if item.text}<p>{item.text}</p>{/if}
                                            </div>
                                            <div class="actions">
                                                {#if !item.steered && !chat.running}
                                                    <button class="nova-icon-button" title={t.panel.edit.button} aria-label={t.panel.edit.button} onclick={() => (editing = { id: item.id, text: item.text })}><Icon icon="pencil" /></button>
                                                {/if}
                                                <button class="nova-icon-button" title={t.common.copy} aria-label={t.panel.copyMessage} onclick={() => copy(item.text)}><Icon icon="clipboard" /></button>
                                            </div>
                                        {/if}
                                    </div>
                                {:else if item.kind === 'assistant'}
                                    {@const streaming = chat.running && at === chat.items.length - 1}
                                    <div class="assistant">
                                        <StreamingMarkdown value={item.text.trim()} {streaming} />
                                        {#if !streaming}
                                            <div class="actions">
                                                <button class="nova-icon-button" title={t.common.copy} aria-label={t.panel.copyAnswer} onclick={() => copy(item.text.trim())}><Icon icon="clipboard" /></button>
                                                {#if item.id === lastAnswerId && !chat.running}
                                                    <button class="nova-icon-button" aria-label={t.panel.regenerate.button} onclick={() => void regenerate()}
                                                            title={settings.chatMode === 'chat' ? t.panel.regenerate.button : `${t.panel.regenerate.button}\n${t.panel.regenerate.hint}`}><Icon icon="arrow-clockwise" /></button>
                                                {/if}
                                            </div>
                                        {/if}
                                    </div>
                                {:else if item.kind === 'thinking'}
                                    <ThinkingStep text={item.text} durationMs={item.durationMs} running={chat.running} />
                                {:else if item.kind === 'tool'}
                                    <ToolCard name={item.call.name} args={item.call.args} result={item.result} />
                                {:else if item.kind === 'question'}
                                    <QuestionCard {item} onanswer={(answer) => chat.answerQuestion(item, answer)} />
                                {:else if item.kind === 'permission'}
                                    <PermissionCard subject={item.subject} target={item.target} agent={item.agent} files={item.files} summary={item.summary} answered={item.answered}
                                                    onanswer={(decision) => chat.answer(item, decision)} />
                                {:else}
                                    <p class={`notice ${item.tone}`}>
                                        <Icon icon={item.tone === 'error' ? 'exclamation-triangle' : 'info-circle'} />{item.text}
                                    </p>
                                {/if}
                            {/if}
                            </div>
                        {/each}

                        {#if chat.running}
                            {#if lastIsUser}
                                {@render replyHeader(true)}
                            {/if}
                            {#if chat.question}
                                <p class="waiting" in:fade={{ duration: 200, delay: 120 }}><Icon icon="chat-dots" margin="right" />{t.panel.waitingForAnswer}</p>
                            {:else if quietlyWorking}
                                <p class="waiting" aria-label={t.panel.workingLabel} in:fade={{ duration: 200, delay: 120 }}><span class="nova-working">{t.panel.working}</span></p>
                            {/if}
                        {/if}
                    </div>
                </div>
                <ScrollIndicator {scroller} />
            </div>

            <div class="dock">
                {#if toast}<p class="toast" role="status">{toast}</p>{/if}

                {#if chat.todos.length}
                    <TodoStrip todos={chat.todos} running={chat.running} ondismiss={() => chat.dismissTodos()} />
                {/if}

                <Composer
                        bind:value={input}
                        queue={chat.queue}
                        onqueuemode={(id, mode) => chat.setQueueMode(id, mode)}
                        onqueueremove={(id) => chat.removeQueued(id)}
                        onqueuesendnow={(id) => chat.sendQueuedNow(id, settings)}
                        running={chat.running}
                        asking={Boolean(chat.question)}
                        disabled={!settings.model}
                        models={chat.models.filter((m) => !(m.capabilities ?? []).some((c) => /embedding|audio/.test(c)))}
                        modelId={settings.model}
                        effort={settings.effort}
                        {vision}
                        approvalMode={settings.approvalMode}
                        onapprovalmode={(approvalMode) => saveSettings({ approvalMode })}
                        chatMode={settings.chatMode}
                        onchatmode={(chatMode) => saveSettings({ chatMode })}
                        shortcuts={shortcuts}
                        onsend={(text, attachments) => void sendMessage(text, attachments)}
                        onstop={() => chat.stop(t.panel.stopped)}
                        onmodel={(model) => saveSettings({ model })}
                        oneffort={(effort) => saveSettings({ effort })}
                        {currentTab}
                        usage={chat.usage}
                        ontranscribe={chat.transcriptionModel ? (audio) => chat.transcribe(audio, settings) : undefined}
                        onnotice={(message) => chat.notify(message, 'error')}
                />

            </div>
        {/if}
    </section>
{/if}

<ImageViewer />

<style lang="scss">
  /* A plain surface behind the chat, as in Nova AI Desktop (not client-lib's page gradient). */
  :global(html),
  :global(body) {
    background: var(--color-background-primary);
  }

  .loader {
    height: 100%;
  }

  /* The welcome and connect pages share one cell, so they overlap while one slides over the other. */
  .stage {
    display: grid;
    height: 100%;
    overflow: hidden;
  }

  .scene {
    grid-area: 1 / 1;
    min-height: 0;
    overflow-y: auto;
  }

  .chat {
    height: 100%;
    display: flex;
    flex-direction: column;
  }

  header {
    flex: none;
    display: flex;
    align-items: center;
    gap: 0.15rem;
    padding: 0.45rem 0.5rem 0.45rem 0.85rem;

    .nova-icon-button {
      width: 1.9rem;
      height: 1.9rem;
      border-radius: 0.5rem;
      color: var(--color-text-secondary);
      font-size: 0.95rem;
    }
  }

  .header-mark {
    width: 1.15rem;
    height: 1.15rem;
    margin-right: 0.45rem;
    color: var(--color-text-primary);
  }

  .title {
    flex: 1;
    overflow: hidden;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .page {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .thread-wrap {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .items {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    // ScrollIndicator replaces the native scrollbar.
    scrollbar-width: none;
    // Messages fade out at the edges instead of being cut off.
    mask-image: linear-gradient(to bottom, transparent, black 1rem, black calc(100% - 1.5rem), transparent);

    &::-webkit-scrollbar {
      display: none;
    }
  }

  .content {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-height: 100%;
    padding: 0.75rem 0.85rem 1.25rem;
  }

  /* New chat: the Nova mark, a greeting that rises in and a few starting points. */
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
    margin: auto 0;
    padding: 1.5rem 0.25rem;
    text-align: center;

    h1 {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0 0.3em;
      margin: 0;
      font-size: 1.45rem;
      font-weight: 500;
    }

    p {
      max-width: 22rem;
      margin-top: -0.25rem;
      color: var(--color-text-secondary);
      font-size: 0.85rem;
    }
  }

  .empty-mark {
    width: 2.75rem;
    height: 2.75rem;
    margin-bottom: 0.25rem;
    color: var(--color-text-primary);
    opacity: 0.6;
  }

  .mask {
    display: inline-block;
    overflow: hidden;
    padding-bottom: 0.2em;
    margin-bottom: -0.2em;
    vertical-align: top;
  }

  .word {
    display: inline-block;
    transform: translateY(150%);
    animation: rise 1.1s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .fade {
    opacity: 0;
    animation: fade-up 1s 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  @keyframes rise {
    to {
      transform: none;
    }
  }

  @keyframes fade-up {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }

  .examples {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }

  /* The user's message: a bubble tinted with the brand colour, as in Nova AI Desktop. */
  .user-row {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.25rem;
  }

  .user {
    max-width: 88%;
    padding: 0.6rem 0.85rem;
    border: 1px solid color-mix(in srgb, var(--color-primary) 54%, var(--color-border-primary));
    border-radius: 18px 18px 6px 18px;
    background: color-mix(in srgb, var(--color-primary) 18%, var(--color-background-secondary));
    color: var(--color-text-primary);
    font-size: 0.95rem;
    line-height: 1.45;

    p {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  }

  /* What came with the message: photos as thumbnails, documents as chips. */
  .sent-files {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.35rem;
    margin: 0;
    padding: 0;
    list-style: none;

    &:not(:last-child) {
      margin-bottom: 0.45rem;
    }

    li {
      min-width: 0;
      max-width: 100%;
    }
  }

  .sent-image {
    display: block;
    padding: 0;
    overflow: hidden;
    border: 0;
    border-radius: 0.7rem;
    background: none;
    cursor: zoom-in;

    img {
      display: block;
      max-width: 100%;
      max-height: 9rem;
      object-fit: cover;
    }
  }

  .sent-file {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    max-width: 100%;
    padding: 0.3rem 0.55rem;
    border-radius: 0.55rem;
    background: color-mix(in srgb, var(--color-background-secondary) 70%, transparent);
    font-size: 0.8rem;

    span {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  /* Editing a message, as in Nova AI Desktop: the full width, the text in a box, actions under it. */
  .user-row.editing {
    align-items: stretch;
  }

  .edit {
    display: grid;
    gap: 0.5rem;
    padding: 0.75rem;
    border: 1px solid color-mix(in srgb, var(--color-primary) 45%, var(--color-border-primary));
    border-radius: 0.9rem;
    background: var(--color-background-secondary);

    textarea {
      width: 100%;
      min-height: 1.6rem;
      padding: 0.15rem 0.2rem;
      border: 0;
      outline: 0;
      resize: none;
      background: transparent;
      color: var(--color-text-primary);
      font: inherit;
      font-size: 0.95rem;
      line-height: 1.45;
    }
  }

  .edit-hint {
    display: flex;
    gap: 0.4rem;
    align-items: baseline;
    color: var(--color-text-muted);
    font-size: 0.75rem;
  }

  .edit-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.4rem;
  }

  .steered-label {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    margin-bottom: 0.15rem;
    color: var(--color-text-muted);
    font-size: 0.7rem;
  }

  .assistant {
    display: grid;
    gap: 0.35rem;
    min-width: 0;
  }

  /* Copy and the like, shown on hover or focus. */
  .actions {
    display: flex;
    gap: 0.25rem;
    opacity: 0;
    pointer-events: none;
    transform: translateY(4px);
    transition: 0.2s;

    .nova-icon-button {
      width: 1.6rem;
      height: 1.6rem;
      border-radius: 0.4rem;
      color: var(--color-text-muted);
      font-size: 0.8rem;
    }
  }

  .user-row:hover .actions,
  .user-row:focus-within .actions,
  .assistant:hover .actions,
  .assistant:focus-within .actions {
    opacity: 1;
    pointer-events: auto;
    transform: none;
  }

  .notice {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
    color: var(--color-text-muted);
    font-size: 0.85rem;

    &.error {
      padding: 0.6rem 0.8rem;
      border: 1px solid color-mix(in srgb, var(--color-danger) 45%, transparent);
      border-radius: 0.75rem;
      background: color-mix(in srgb, var(--color-danger) 8%, transparent);
      color: var(--color-text-secondary);
      overflow-wrap: anywhere;

      :global(.icon) {
        color: var(--color-danger);
      }
    }
  }

  .reply-header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: -0.4rem;
    min-width: 0;
    font-weight: 600;
  }

  .reply-model {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .live-dot {
    width: 7px;
    height: 7px;
    flex: none;
    border-radius: 50%;
    background: var(--color-primary);
    animation: nova-pulse 1.6s ease-in-out infinite;
  }

  .waiting {
    display: flex;
    align-items: center;
    color: var(--color-text-muted);
    font-size: 0.85rem;
  }

  .dock {
    flex: none;
    padding: 0.25rem 0.65rem 0.65rem;
  }

  .toast {
    width: fit-content;
    max-width: 100%;
    margin: 0 auto 0.5rem;
    padding: 0.35rem 0.8rem;
    border: 1px solid var(--color-border-primary);
    border-radius: 999px;
    background: var(--color-background-secondary);
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);
    font-size: 0.8rem;
    animation: fade-up 0.25s ease-out;
  }

  @media (prefers-reduced-motion: reduce) {
    .word,
    .fade {
      animation: none;
      transform: none;
      opacity: 1;
    }
  }

  @media (forced-colors: active) {
    .live-dot {
      forced-color-adjust: none;
      background: Highlight;
    }

    .user {
      border-color: CanvasText;
    }
  }
</style>

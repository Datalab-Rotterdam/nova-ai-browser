<script lang="ts">
    import { NOVA_ACCOUNT_KEY, novaAccount } from '../lib/novaAccount';
    import { onDestroy } from 'svelte';
    import markUrl from '../assets/nova-mark.svg?url';
    import { Brand, Card, Main, Navbar, Page, Sidebar, SidebarGroup, SidebarItem, ThemeToggler } from '$lib/client-lib/components';
    import { isMobile } from '$lib/client-lib/helpers/sizes.helper';
    import type { Icons } from '$lib/client-lib/components/icons/Icon.svelte';
    import Button from '$lib/client-lib/components/actions/Button.svelte';
    import Icon from '$lib/client-lib/components/icons/Icon.svelte';
    import { applyLanguage, t } from '$lib/i18n/index.svelte';
    import { DEFAULT_SETTINGS, loadSettings, onSettingsChanged, saveSettings, type Settings as SettingsData } from '../lib/settings';
    import { ChatSession } from '../sidepanel/chat.svelte';
    import Settings from '../sidepanel/components/Settings.svelte';
    import Shortcuts from './Shortcuts.svelte';
    import Watchlist from './Watchlist.svelte';

    type Page = 'general' | 'shortcuts' | 'watchlist' | 'permissions' | 'agents' | 'advanced';

    /** The sections; their names and descriptions are in i18n (`t.settings.pages`). */
    const PAGES: Array<{ id: Page; icon: Icons }> = [
        { id: 'general', icon: 'sliders' },
        { id: 'shortcuts', icon: 'lightning-charge' },
        { id: 'watchlist', icon: 'bell' },
        { id: 'permissions', icon: 'shield-check' },
        { id: 'agents', icon: 'plug' },
        { id: 'advanced', icon: 'gear' }
    ];

    const chat = new ChatSession();
    let settings = $state<SettingsData>(DEFAULT_SETTINGS);
    let loaded = $state(false);
    let collapsed = $state(false);
    let shortcut = $state<string | undefined>();

    let welcome = $state(location.hash === '#welcome');

    const initial = location.hash.slice(1) as Page;
    let page = $state<Page>(PAGES.some((entry) => entry.id === initial) ? initial : 'general');

    function dismissWelcome() {
        welcome = false;
        history.replaceState(null, '', `#${page}`);
    }

    function show(next: Page) {
        welcome = false;
        page = next;
        history.replaceState(null, '', `${location.pathname}#${next}`);
    }

    void loadSettings().then((value) => {
        applyLanguage(value.language);
        settings = value;
        loaded = true;
        void chat.loadModels(value);
    });
    const stop = onSettingsChanged((next) => {
        applyLanguage(next.language);
        const reload = next.apiKey !== settings.apiKey || next.baseUrl !== settings.baseUrl;
        settings = next;
        if (reload) void chat.loadModels(next);
    });

    async function loadShortcut() {
        const commands = await chrome.commands.getAll();
        shortcut = commands.find((command) => command.name === 'toggle-panel')?.shortcut || undefined;
    }
    void loadShortcut();
    // Coming back from the browser's shortcut page: pick up what the user set.
    window.addEventListener('focus', loadShortcut);
    onDestroy(() => {
        stop();
        window.removeEventListener('focus', loadShortcut);
    });

    // Nova's panel is not needed next to its own settings, except on the welcome page, where the user tries it.
    $effect(() => {
        const enabled = welcome;
        void chrome.tabs.getCurrent().then((tab) => {
            if (tab?.id !== undefined) void chrome.sidePanel.setOptions({ tabId: tab.id, enabled }).catch(() => undefined);
        });
    });

    let windowId: number | undefined;
    let panelOpened = $state(false);
    void chrome.tabs.getCurrent().then((tab) => (windowId = tab?.windowId));

    /** Called straight from a click: sidePanel.open needs the user gesture. */
    function openPanel() {
        if (windowId === undefined) return;
        void chrome.sidePanel.open({ windowId }).then(() => (panelOpened = true)).catch(() => undefined);
    }

    const signedIn = $derived(loaded && Boolean(settings.apiKey));
    const steps = $derived([
        {
            id: 'open',
            title: t.onboarding.setup.openTitle,
            done: panelOpened || signedIn,
            text: t.onboarding.setup.openText(shortcut)
        },
        { id: 'signin', title: t.onboarding.setup.signInTitle, done: signedIn, text: t.onboarding.setup.signInText },
        {
            id: 'tab',
            title: t.onboarding.setup.tabTitle,
            done: false,
            text: t.onboarding.setup.tabText
        }
    ]);
    const currentStep = $derived(steps.findIndex((step) => !step.done));
    const allDone = $derived(currentStep === -1 || currentStep === steps.length - 1 ? signedIn : false);

    const SHORTCUTS_URL = navigator.userAgent.includes('Edg/') ? 'edge://extensions/shortcuts' : 'chrome://extensions/shortcuts';

    function configureShortcut() {
        void chrome.tabs.create({ url: SHORTCUTS_URL });
    }

    async function signOut() {
        await novaAccount.signOut();
        await saveSettings({ apiKey: '' });
    }

    const currentId = $derived((PAGES.find((entry) => entry.id === page) ?? PAGES[0]).id);
    const current = $derived({ label: t.settings.pages[currentId].label, title: t.settings.pages[currentId].label, description: t.settings.pages[currentId].description });
    // Signed in with a Nova account: who; with a key: a glimpse of it.
    let accountName = $state('');
    $effect(() => {
        if (settings.apiKey === NOVA_ACCOUNT_KEY) void novaAccount.read().then((account) => (accountName = account?.email ?? account?.name ?? ''));
    });
    const keyPreview = $derived(
        settings.apiKey === NOVA_ACCOUNT_KEY ? accountName : settings.apiKey ? `${settings.apiKey.slice(0, 7)}…${settings.apiKey.slice(-4)}` : ''
    );
</script>

{#snippet brand()}
    <div class="connect-brand"><span class="nova-mark connect-mark" style:--mark-url={`url("${markUrl}")`} aria-hidden="true"></span><span>Nova AI</span></div>
{/snippet}

{#if loaded && welcome}
    <!-- The first run, as Nova AI Desktop's connect screen: one narrow card in the middle of the page. -->
    <main class="connect-screen">
        {@render brand()}
        <Card class="connect-card">
            <h1>{t.onboarding.setup.title}</h1>
            <p class="lead">{t.onboarding.setup.lead}</p>
            <ol class="connect-steps">
                {#each steps as step, index (step.id)}
                    <li class="step" class:done={step.done} class:current={index === currentStep}>
                        <strong aria-hidden="true">{#if step.done}<Icon icon="check-lg" />{:else}{index + 1}{/if}</strong>
                        <div>
                            <h2>{step.title}{#if step.done}<span class="sr">{t.onboarding.setup.done}</span>{/if}</h2>
                            <p>{@html step.text}</p>
                            {#if step.id === 'open' && !step.done}
                                <div><Button variant="primary" onclick={openPanel}><Icon icon="layout-sidebar-reverse" margin="right" />{t.onboarding.setup.openHere}</Button></div>
                            {/if}
                        </div>
                    </li>
                {/each}
            </ol>
            <p class="control">
                <Icon icon="shield-check" />
                <span>{@html t.onboarding.setup.control}</span>
            </p>
            <div class="connect-actions">
                <Button variant={allDone ? 'primary' : 'default'} transparent={!allDone} onclick={dismissWelcome}>{allDone ? t.onboarding.setup.gotIt : t.onboarding.setup.skip}</Button>
            </div>
        </Card>
    </main>
{:else if loaded && (settings.apiKey || page === 'watchlist')}
    <Brand shell text="Nova AI" hideText={collapsed} aria-label={t.settings.shell.brand}>
        {#snippet icon()}<span class="nova-mark brand-mark" style:--mark-url={`url("${markUrl}")`} aria-hidden="true"></span>{/snippet}
    </Brand>

    <Navbar>
        <div class="crumbs"><span>{t.settings.shell.settings}</span><span class="sep">/</span><strong>{current.label}</strong></div>
        {#if !$isMobile}
            <nav class="actions" aria-label={t.settings.shell.globalActions}>
                {#if signedIn}<span class="account" title={t.settings.shell.apiKey}><i class="bi bi-check-circle-fill ok" aria-hidden="true"></i>{t.settings.shell.signedIn} <code>{keyPreview}</code></span>{/if}
                <ThemeToggler />
            </nav>
        {/if}
    </Navbar>

    <Sidebar bind:collapsed>
        <SidebarGroup title={t.settings.shell.settings}>
            {#each PAGES.filter((entry) => signedIn || entry.id === 'general' || entry.id === 'watchlist') as entry (entry.id)}
                <SidebarItem icon={entry.icon} text={t.settings.pages[entry.id].label} active={page === entry.id} onclick={() => show(entry.id)} hideSidebarOnMobile />
            {/each}
        </SidebarGroup>
        {#snippet footer()}
            {#if $isMobile}
                <div class="drawer-account">
                    {#if signedIn}<span class="account" title={t.settings.shell.apiKey}><i class="bi bi-check-circle-fill ok" aria-hidden="true"></i>{t.settings.shell.signedIn} <code>{keyPreview}</code></span>{/if}
                    <ThemeToggler />
                </div>
            {/if}
            <SidebarItem icon="shield-lock" text={t.settings.shell.privacy} href="https://datalabrotterdam.com/privacy-policy" target="_blank" rel="noopener" />
            {#if signedIn}<SidebarItem icon="box-arrow-right" text={t.settings.shell.signOut} onclick={signOut} />{/if}
        {/snippet}
    </Sidebar>

    <Main>
        <Page title={current.title} description={current.description} fit breakpoints>
            <div class="stack">
                {#if page === 'shortcuts'}
                    <Shortcuts {settings} />
                {:else if page === 'watchlist'}
                    <Watchlist notifications={settings.watchNotifications} />
                {:else}
                <Settings {settings} models={chat.models} modelsError={chat.modelsError} onreloadmodels={() => chat.loadModels(settings)} {page} />
                {/if}
                {#if page === 'general'}
                    <Card title={t.settings.keyboard.title} description={t.settings.keyboard.description}>
                        <div class="shortcut">
                            <div>
                                <div class="label">{t.settings.keyboard.label}</div>
                                <div class="value">{#if shortcut}<kbd>{shortcut}</kbd>{:else}{t.settings.keyboard.none}{/if}</div>
                            </div>
                            <Button variant="default" class="configure" onclick={configureShortcut}><i class="bi bi-keyboard" style="margin-right: 8px"></i>{t.settings.keyboard.configure}</Button>
                        </div>
                    </Card>
                {/if}
            </div>
        </Page>
    </Main>
{:else if loaded}
    <!-- Signed out: the same narrow card, pointing to the side panel where you sign in. -->
    <main class="connect-screen">
        {@render brand()}
        <Card class="connect-card">
            <h1>{t.onboarding.signIn.title}</h1>
            <p class="lead">{t.onboarding.signIn.lead}</p>
            <div class="connect-actions">
                <Button transparent onclick={() => show('watchlist')}>{t.onboarding.signIn.watchlist}</Button>
                <Button variant="primary" onclick={openPanel}><Icon icon="layout-sidebar-reverse" margin="right" />{t.onboarding.signIn.open}</Button>
            </div>
        </Card>
    </main>
{/if}

<style lang="scss">
  .brand-mark {
    display: inline-block;
    width: 28px;
    height: 28px;
  }

  .crumbs {
    display: flex;
    align-items: center;
    gap: 8px;

    .sep {
      color: var(--color-text-muted);
    }
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .drawer-account {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 12px;
    flex-wrap: wrap;
  }

  .account {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--color-text-secondary);
  }

  .ok {
    color: var(--color-success);
  }

  /* The first-run and sign-in screens, as Nova AI Desktop's connect screen. */
  .connect-screen {
    display: grid;
    place-content: safe center;
    justify-items: center;
    min-height: 100dvh;
    padding: 2rem 1.25rem 3rem;
    background: var(--color-background-page);
  }

  .connect-brand {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    margin-bottom: 1.5rem;
    font-size: 1.6rem;
    font-weight: 500;
  }

  .connect-mark {
    width: 2.5rem;
    height: 2.5rem;
  }

  .connect-screen :global(.connect-card) {
    width: min(100%, 490px);
    padding: 1.8rem;
    text-align: left;
  }

  h1 {
    margin: 0 0 0.65rem;
    font-size: 1.55rem;
    font-weight: 500;
  }

  .lead {
    margin: 0;
    color: var(--color-text-secondary);
    line-height: 1.55;
  }

  .connect-steps {
    display: grid;
    gap: 1.5rem;
    margin: 1.75rem 0 0;
    padding: 1.5rem 0 0;
    border-top: 1px solid var(--color-border-primary);
    list-style: none;
  }

  .step {
    display: grid;
    grid-template-columns: 1.75rem 1fr;
    gap: 0.9rem;

    > div {
      display: grid;
      gap: 0.75rem;
    }

    > strong {
      display: grid;
      place-items: center;
      width: 1.75rem;
      height: 1.75rem;
      border-radius: 50%;
      background: color-mix(in srgb, var(--color-text-primary) 7%, transparent);
      color: var(--color-text-muted);
      font-size: 0.85rem;
      font-weight: 600;
    }

    &.current > strong {
      background: var(--color-primary-soft);
      color: var(--color-primary);
    }

    &.done > strong {
      background: color-mix(in srgb, var(--color-success) 16%, transparent);
      color: var(--color-success);
    }

    h2 {
      margin: 0.1rem 0 -0.4rem;
      font-size: 1rem;
      font-weight: 600;
    }

    &:not(.current):not(.done) h2 {
      color: var(--color-text-secondary);
    }

    p {
      margin: 0;
      color: var(--color-text-muted);
      font-size: 0.875rem;
      line-height: 1.5;
    }
  }

  .control {
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
    margin: 1.75rem 0 0;
    padding: 0.7rem 0.85rem;
    border: 1px solid var(--color-border-primary);
    border-radius: 0.75rem;
    background: var(--color-background-tertiary);
    color: var(--color-text-secondary);
    font-size: 0.82rem;
    line-height: 1.5;

    > :global(.icon) {
      flex: none;
      margin-top: 0.15rem;
      color: var(--color-primary);
    }

    :global(strong) {
      color: var(--color-text-primary);
      font-weight: 600;
    }
  }

  .connect-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    margin-top: 1.5rem;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .stack {
    display: grid;
    gap: 16px;
  }

  .shortcut {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;

    .label {
      font-weight: 600;
    }

    .value {
      margin-top: 2px;
      color: var(--color-text-muted);
    }
  }

  :global(kbd) {
    padding: 1px 8px;
    border: 1px solid var(--color-border-primary);
    border-radius: 4px;
    background: var(--color-background-tertiary);
    font-family: inherit;
  }
</style>

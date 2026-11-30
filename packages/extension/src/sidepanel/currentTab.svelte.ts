/**
 * The tab the user is looking at in the panel's window, and whether Nova may use it. Allowed by
 * default: it joins the Nova tab group when the user sends a message in browser mode. The user
 * can keep a tab private; that tab then leaves the group and stays out of it. Private tabs are
 * kept in session storage, so they last until the browser closes.
 */
import { addCurrentTab } from '../lib/bridge';
import { t } from '../lib/i18n/core';

const GROUP_KEY = 'novaGroupId';
const PRIVATE_KEY = 'novaPrivateTabs';

/** Pages Nova cannot read or act on: browser pages, extension pages and the extension stores. */
export function canUseUrl(url: string | undefined): boolean {
    if (!url || !/^(https?|file):/i.test(url)) return false;
    try {
        const { hostname, pathname } = new URL(url);
        if (hostname === 'chromewebstore.google.com' || hostname === 'microsoftedge.microsoft.com') return false;
        return !(hostname === 'chrome.google.com' && pathname.startsWith('/webstore'));
    } catch {
        return false;
    }
}

export interface TabView {
    id: number;
    url: string;
    title: string;
    favIconUrl?: string;
    groupId: number;
}

export class CurrentTab {
    tab = $state<TabView | undefined>();
    private groupId = $state<number | undefined>();
    private privateTabs = $state<number[]>([]);
    private windowId: number | undefined;
    private readonly stops: Array<() => void> = [];

    /** Nova can work on this page at all. */
    readonly usable = $derived(canUseUrl(this.tab?.url));
    /** The user did not keep this tab private. */
    readonly allowed = $derived(this.tab !== undefined && !this.privateTabs.includes(this.tab.id));
    /** The tab is in the Nova group: Nova can use it right now. */
    readonly shared = $derived(this.tab !== undefined && this.groupId !== undefined && this.tab.groupId === this.groupId);
    readonly host = $derived.by(() => {
        try {
            const url = new URL(this.tab?.url ?? '');
            if (url.protocol === 'file:') return url.pathname.split('/').pop() || t.panel.tab.localFile;
            // Browser and extension pages: their title says more than "version" or an extension id.
            return /^https?:$/.test(url.protocol) ? url.hostname.replace(/^www\./, '') : this.tab?.title || t.panel.tab.thisPage;
        } catch {
            return this.tab?.title ?? '';
        }
    });

    start(): () => void {
        void this.load();
        const onActivated = (info: { tabId: number; windowId: number }) => {
            if (info.windowId === this.windowId) void this.refresh();
        };
        const onUpdated = (tabId: number) => {
            if (tabId === this.tab?.id) void this.refresh();
        };
        const onStorage = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
            if (area !== 'session') return;
            if (GROUP_KEY in changes) this.groupId = changes[GROUP_KEY].newValue as number | undefined;
            if (PRIVATE_KEY in changes) this.privateTabs = (changes[PRIVATE_KEY].newValue as number[] | undefined) ?? [];
        };
        chrome.tabs.onActivated.addListener(onActivated);
        chrome.tabs.onUpdated.addListener(onUpdated);
        chrome.storage.onChanged.addListener(onStorage);
        return () => {
            chrome.tabs.onActivated.removeListener(onActivated);
            chrome.tabs.onUpdated.removeListener(onUpdated);
            chrome.storage.onChanged.removeListener(onStorage);
        };
    }

    private async load(): Promise<void> {
        this.windowId = (await chrome.windows.getCurrent()).id;
        const stored = await chrome.storage.session.get([GROUP_KEY, PRIVATE_KEY]);
        this.groupId = stored[GROUP_KEY] as number | undefined;
        this.privateTabs = (stored[PRIVATE_KEY] as number[] | undefined) ?? [];
        await this.refresh();
    }

    private async refresh(): Promise<void> {
        const [tab] = await chrome.tabs.query({ active: true, windowId: this.windowId });
        this.tab = tab?.id === undefined ? undefined : {
            id: tab.id,
            url: tab.url ?? tab.pendingUrl ?? '',
            title: tab.title ?? '',
            favIconUrl: tab.favIconUrl,
            groupId: tab.groupId
        };
    }

    /** Allows or keeps private the current tab. Allowing adds it to the group at once; private takes it out. */
    async setAllowed(allowed: boolean): Promise<void> {
        const tab = this.tab;
        if (!tab) return;
        const next = allowed ? this.privateTabs.filter((id) => id !== tab.id) : [...new Set([...this.privateTabs, tab.id])];
        await chrome.storage.session.set({ [PRIVATE_KEY]: next });
        this.privateTabs = next;
        if (allowed && this.usable) await addCurrentTab(tab.id);
        else if (!allowed && this.shared) await chrome.tabs.ungroup(tab.id);
        await this.refresh();
    }

    /** Before a message in browser mode: the current tab joins the group, unless kept private. */
    async share(): Promise<void> {
        const tab = this.tab;
        if (!tab || !this.usable || !this.allowed || this.shared) return;
        await addCurrentTab(tab.id).catch(() => undefined);
        await this.refresh();
    }
}

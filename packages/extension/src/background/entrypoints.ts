/**
 * Ways into Nova from outside the panel: the right-click menu, the address bar keyword and the
 * first-run page. Chat actions prefill a prompt. Watch actions save a watch and open the watchlist.
 */
import { syncLocale, t } from '../lib/i18n/service';
import { addTabToGroup } from './tabs';
import { createWatch } from './watches';

export const PENDING_PROMPT = 'pendingPrompt';

const MENU = {
    selection: 'nova-selection',
    page: 'nova-page',
    link: 'nova-link',
    watchSelection: 'nova-watch',
    watchPage: 'nova-watch-page'
} as const;

const WEB_PAGES = ['http://*/*', 'https://*/*'];

// The service worker starts in English; the prompts a menu click prefills follow the settings.
void syncLocale();

/** The prompt for a context menu click; `undefined` for an item that is not ours. */
export function promptFor(info: { menuItemId: string | number; selectionText?: string; linkUrl?: string; pageUrl?: string }): string | undefined {
    switch (info.menuItemId) {
        case MENU.selection:
            return t.background.prompts.selection(info.pageUrl, (info.selectionText ?? '').trim());
        case MENU.page:
            return t.background.prompts.page;
        case MENU.link:
            return t.background.prompts.link(info.linkUrl);
        default:
            return undefined;
    }
}

async function openPanel(windowId: number | undefined, prompt: string): Promise<void> {
    await chrome.storage.session.set({ [PENDING_PROMPT]: { text: prompt, at: Date.now() } });
    if (windowId !== undefined) await chrome.sidePanel.open({ windowId }).catch(() => undefined);
}

/** The right-click menu and the address bar suggestion, in the language from the settings. */
async function createMenus(): Promise<void> {
    await syncLocale();
    const menus = t.background.menus;
    chrome.contextMenus.removeAll(() => {
        chrome.contextMenus.create({ id: MENU.selection, title: menus.askSelection, contexts: ['selection'] });
        chrome.contextMenus.create({ id: MENU.page, title: menus.summarizePage, contexts: ['page'] });
        chrome.contextMenus.create({ id: MENU.link, title: menus.askLink, contexts: ['link'] });
        chrome.contextMenus.create({ id: MENU.watchSelection, title: menus.watchSelection, contexts: ['selection'], documentUrlPatterns: WEB_PAGES });
        chrome.contextMenus.create({ id: MENU.watchPage, title: menus.watchPage, contexts: ['page', 'selection'], documentUrlPatterns: WEB_PAGES });
    });
    chrome.omnibox.setDefaultSuggestion({ description: t.background.omnibox });
}

// A language switch in Settings renames the menus at once.
chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings) return;
    const before = (changes.settings.oldValue as { language?: string } | undefined)?.language;
    const after = (changes.settings.newValue as { language?: string } | undefined)?.language;
    if (before !== after) void createMenus();
});
chrome.runtime.onStartup.addListener(() => void createMenus());

chrome.runtime.onInstalled.addListener((details) => {
    void createMenus();
    if (details.reason === 'install') {
        void chrome.tabs.create({ url: chrome.runtime.getURL('src/options/index.html#welcome') });
    }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === MENU.watchSelection || info.menuItemId === MENU.watchPage) {
        void createWatch(info.menuItemId === MENU.watchPage ? 'page' : 'selection', info, tab).catch(() => undefined);
        return;
    }
    // Already in the language from the settings: the menus are (re)made after syncLocale.
    const prompt = promptFor(info);
    if (!prompt) return;
    // Opening the panel needs the click as the user gesture, so nothing is awaited before it.
    const windowId = tab?.windowId;
    if (windowId !== undefined) void chrome.sidePanel.open({ windowId }).catch(() => undefined);
    void chrome.storage.session.set({ [PENDING_PROMPT]: { text: prompt, at: Date.now() } });
    // The page the user asked about is the one Nova should look at.
    if ((info.menuItemId === MENU.selection || info.menuItemId === MENU.page) && tab?.id !== undefined) {
        void addTabToGroup(tab.id).catch(() => undefined);
    }
});

// `nova <question>` in the address bar.
chrome.omnibox.onInputEntered.addListener((text) => {
    const question = text.trim();
    if (!question) return;
    void chrome.windows.getCurrent().then((win) => openPanel(win.id, question));
});

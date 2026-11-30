import type { Icons } from '$lib/client-lib/components/icons/Icon.svelte';
import type { LanguagePreference } from './i18n/core';
import type { SiteRule } from '@datalabrotterdam/nova-ai-browser-protocol';

export interface AcpAgentConfig {
    name: string;
    command: string;
    args: string[];
}

/**
 * When Nova asks before acting on a site, like nova-ai-vscode's `nova.agent.approvalMode`:
 * - ask: before Nova reads or acts on a site for the first time;
 * - autoAll: never (sites the user blocked stay blocked; external agents still need approval).
 */
export type ApprovalMode = 'ask' | 'autoAll';

/** Permission modes as the composer's menu shows them; their text is in i18n (`t.panel.permissions`). */
export const PERMISSION_OPTIONS: readonly { mode: ApprovalMode; icon: Icons }[] = [
    { mode: 'ask', icon: 'key' },
    { mode: 'autoAll', icon: 'exclamation-triangle' }
];

/** "browser": Nova uses the browser tools; "chat": a plain chat, Nova does not touch the browser. */
export type ChatMode = 'browser' | 'chat';

export const CHAT_MODE_OPTIONS: readonly { mode: ChatMode; icon: Icons }[] = [
    { mode: 'browser', icon: 'globe2' },
    { mode: 'chat', icon: 'chat-dots' }
];

export interface Settings {
    apiKey: string;
    baseUrl: string;
    model: string;
    /** Chosen reasoning effort; models that do not accept it get a default (see `effortFor`). */
    effort: string;
    /** "auto" follows the model's capabilities from models.list(). */
    vision: 'auto' | 'on' | 'off';
    maxRounds: number;
    approvalMode: ApprovalMode;
    /** Whether Nova uses the browser or only chats; the composer switches it. */
    chatMode: ChatMode;
    /** The language of the extension's text; `system` follows the browser. */
    language: LanguagePreference;
    allowJavascript: boolean;
    showCursorInScreenshots: boolean;
    /** Let VS Code, Claude Code and ACP agents use the browser through the native host. */
    externalAgents: boolean;
    acpAgents: AcpAgentConfig[];
    /** Shows the tool tester in the side panel. Only offered in builds that include it (see lib/build.ts). */
    developerTools: boolean;
    /** "Ask" mode: Nova may read pages but not change them. */
    readOnly: boolean;
    /** Per-site behavior on top of the approval mode (see protocol/src/siteRules.ts). */
    siteRules: SiteRule[];
    /** Notify when a scheduled task is done. */
    taskNotifications: boolean;
    watchNotifications: boolean;
}

export const DEFAULT_BASE_URL = 'https://api.nova.datalabrotterdam.nl/v1';

export const DEFAULT_SETTINGS: Settings = {
    apiKey: '',
    baseUrl: DEFAULT_BASE_URL,
    model: '',
    effort: '',
    vision: 'auto',
    maxRounds: 40,
    approvalMode: 'ask',
    chatMode: 'browser',
    language: 'system',
    allowJavascript: false,
    showCursorInScreenshots: false,
    externalAgents: true,
    developerTools: false,
    readOnly: false,
    siteRules: [],
    taskNotifications: true,
    watchNotifications: true,
    acpAgents: [{ name: 'Nova AI CLI', command: 'nova-ai-cli', args: ['--acp'] }]
};

const KEY = 'settings';

/** Stored settings over the defaults; settings saved before `approvalMode` keep their old choice. */
function withDefaults(stored: (Partial<Settings> & { askBeforeActing?: boolean }) | undefined): Settings {
    const { askBeforeActing, ...rest } = stored ?? {};
    const approvalMode: ApprovalMode = rest.approvalMode === 'ask' || rest.approvalMode === 'autoAll'
        ? rest.approvalMode
        : askBeforeActing === false ? 'autoAll' : 'ask';
    return { ...DEFAULT_SETTINGS, ...rest, approvalMode };
}

export async function loadSettings(): Promise<Settings> {
    const stored = await chrome.storage.local.get(KEY);
    return withDefaults(stored[KEY] as Partial<Settings> | undefined);
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
    const next = { ...(await loadSettings()), ...patch };
    await chrome.storage.local.set({ [KEY]: next });
    return next;
}

export function onSettingsChanged(listener: (settings: Settings) => void): () => void {
    const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
        if (area === 'local' && changes[KEY]) {
            listener(withDefaults(changes[KEY].newValue as Partial<Settings> | undefined));
        }
    };
    chrome.storage.onChanged.addListener(handler);
    return () => chrome.storage.onChanged.removeListener(handler);
}

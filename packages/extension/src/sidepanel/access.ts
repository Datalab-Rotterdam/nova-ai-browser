/**
 * What Nova may use for the next message, as one choice under the message box: this tab, no tab
 * (the browser, but not the page you are on), or no browser at all (just chat). It joins the chat
 * mode (a setting) and whether this tab is private (per tab) into the rows the user picks from.
 */
import type { Icons } from '$lib/client-lib/components/icons/Icon.svelte';
import { t } from '../lib/i18n/core';
import type { ChatMode } from '../lib/settings';
import type { CurrentTab } from './currentTab.svelte';

/** `unusable`: in the browser, on a page Nova cannot use (it opens a tab of its own). */
export type Access = 'allowed' | 'private' | 'unusable' | 'chat';

export interface AccessOption {
    value: Access;
    /** Short, for the chip. */
    label: string;
    /** Full, for the menu and the chip's tooltip. */
    long: string;
    description: string;
    icon: Icons;
    ok?: boolean;
}

export function accessOf(chatMode: ChatMode, currentTab: CurrentTab): Access {
    if (chatMode === 'chat') return 'chat';
    if (!currentTab.tab || !currentTab.usable) return 'unusable';
    return currentTab.allowed ? 'allowed' : 'private';
}

/** The rows to pick from: this tab (or why it cannot be used), no tab, no browser. */
export function accessOptions(currentTab: CurrentTab): AccessOption[] {
    const words = t.panel.tab;
    const usable = !!currentTab.tab && currentTab.usable;
    return [
        ...(usable
            ? [
                { value: 'allowed' as const, label: words.short.allowed, long: words.allowed, description: words.allowedHint(currentTab.host), icon: 'check-circle' as const, ok: true },
                { value: 'private' as const, label: words.short.private, long: words.private, description: words.privateHint(currentTab.host), icon: 'eye-slash' as const }
            ]
            : [{ value: 'unusable' as const, label: words.short.unusable, long: words.unusable, description: words.unusableHint, icon: 'slash-circle' as const }]),
        { value: 'chat', label: words.short.noBrowser, long: words.noBrowser, description: words.noBrowserHint, icon: 'chat-dots' }
    ];
}

/** Applies a picked row: the chat mode, and for a usable tab whether Nova may use it. */
export function setAccess(access: Access, currentTab: CurrentTab, onchatmode: (mode: ChatMode) => void): void {
    onchatmode(access === 'chat' ? 'chat' : 'browser');
    if (access === 'allowed' || access === 'private') void currentTab.setAllowed(access === 'allowed');
}

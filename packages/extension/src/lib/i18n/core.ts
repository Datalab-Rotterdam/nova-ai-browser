/**
 * The extension's text in English and Dutch, one module per area. Each exports `en`, and `nl`
 * typed as `typeof en`, so a missing, extra or differently shaped Dutch message is a type error.
 * Same setup as Nova AI Desktop's i18n (see README.md here).
 *
 * Plain TypeScript, so the service worker and the unit tests use it too; pages import
 * `index.svelte.ts`, which makes `t` follow a language switch.
 */
import * as background from './background';
import * as common from './common';
import * as onboarding from './onboarding';
import * as panel from './panel';
import * as settings from './settings';
import * as steps from './steps';

const areas = { background, common, onboarding, panel, settings, steps };

export type Locale = 'en' | 'nl';
/** The language setting: `system` follows the browser. */
export type LanguagePreference = 'system' | Locale;
export type Messages = { [Area in keyof typeof areas]: (typeof areas)[Area]['en'] };

let current: Locale = 'en';
let read = (): Locale => current;

/** `system`, or nothing chosen, follows the browser: Dutch for Dutch, English otherwise. */
export function resolveLocale(preference: string | null | undefined, system: string | undefined): Locale {
    if (preference === 'en' || preference === 'nl') return preference;
    return (system ?? '').toLowerCase().startsWith('nl') ? 'nl' : 'en';
}

/** The browser's language, where there is one. */
export function systemLanguage(): string {
    try {
        return globalThis.chrome?.i18n?.getUILanguage?.() ?? globalThis.navigator?.language ?? 'en';
    } catch {
        return 'en';
    }
}

export function useLocale(locale: Locale): void {
    current = locale;
}

/** Lets the pages read the language from reactive state, so text follows a switch. */
export function bindReader(reader: () => Locale): void {
    read = reader;
}

/** The current language, also for `Intl` and `toLocale…String`, so dates match the text. */
export const locale = (): Locale => read();

/**
 * The text in the current language: `t.panel.newChat`, or `t.panel.steps(3)` for a message with
 * values. Read in markup, `$derived` or a getter, it follows a language switch.
 */
export const t = new Proxy({} as Messages, {
    get: (_, area) => areas[area as keyof Messages][read()]
});

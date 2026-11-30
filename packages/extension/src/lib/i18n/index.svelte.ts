/**
 * `t` for the extension's pages (side panel, settings, permission window): the language lives
 * in reactive state, so markup follows a switch. The choice is kept in localStorage too, so a
 * page opens in the right language before the settings load. See core.ts.
 */
import { bindReader, resolveLocale, systemLanguage, useLocale, type LanguagePreference, type Locale } from './core';

export { locale, t, type LanguagePreference, type Locale } from './core';

const STORAGE_KEY = 'nova-language';

function stored(): string | null {
    try {
        return localStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
}

let current = $state<Locale>(resolveLocale(stored(), systemLanguage()));
bindReader(() => current);

function use(next: Locale): void {
    current = next;
    useLocale(next);
    document.documentElement.lang = next;
}
use(current);

// Another page of the extension (same origin) switched the language.
window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) use(resolveLocale(event.newValue, systemLanguage()));
});

/** Applies the language setting; `system` follows the browser. */
export function applyLanguage(preference: LanguagePreference | undefined): void {
    try {
        localStorage.setItem(STORAGE_KEY, preference ?? 'system');
    } catch {
        /* Without storage the next page briefly uses the browser's language. */
    }
    use(resolveLocale(preference, systemLanguage()));
}

/** `t` in the service worker: no reactive state there; the language comes from the settings. */
import { loadSettings } from '../settings';
import { resolveLocale, systemLanguage, useLocale } from './core';

export { t, locale } from './core';

/** Sets the language from the settings; call before showing text (menus, notifications). */
export async function syncLocale(): Promise<void> {
    const settings = await loadSettings().catch(() => undefined);
    useLocale(resolveLocale(settings?.language, systemLanguage()));
}

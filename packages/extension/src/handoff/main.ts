/**
 * Asks the user to go on in Nova with a task another Nova app handed over (background/handoff.ts).
 * The side panel only opens on a user gesture: the click on Continue is that gesture.
 */
import '../lib/theme.scss';
import markUrl from '../assets/nova-mark.svg?url';
import '../permission/permission.scss';
import { resolveLocale, systemLanguage, t, useLocale } from '../lib/i18n/core';
import { PENDING_TASK, updateHandoff } from '../lib/handoff';

const params = new URLSearchParams(location.search);
const from = params.get('from') || 'Nova AI';
const task = params.get('task') ?? '';
const windowId = Number(params.get('window'));
const handoff = params.get('handoff') ?? '';

// Same language as the rest of the extension (its pages share localStorage).
let preference: string | null = null;
try {
    preference = localStorage.getItem('nova-language');
} catch {
    /* No storage: follow the browser. */
}
const locale = resolveLocale(preference, systemLanguage());
useLocale(locale);
document.documentElement.lang = locale;
const words = t.background.handoff;

document.getElementById('title')!.textContent = words.title(from);
document.getElementById('explain')!.textContent = words.explain;
document.getElementById('task')!.textContent = task;
document.title = words.title(from);
document.querySelector<HTMLElement>('.mark')!.style.setProperty('--mark-url', `url("${markUrl}")`);

const continueButton = document.getElementById('continue') as HTMLButtonElement;
const laterButton = document.getElementById('later') as HTMLButtonElement;
continueButton.textContent = words.continue;
laterButton.textContent = words.later;
continueButton.focus();

continueButton.addEventListener('click', () => {
    // At once, before anything is awaited: only then does the click count as the gesture.
    const opening = Number.isInteger(windowId)
        ? chrome.sidePanel.open({ windowId })
        : chrome.windows.getLastFocused({ windowTypes: ['normal'] }).then((win) => chrome.sidePanel.open({ windowId: win.id! }));
    void opening.catch(() => undefined).finally(() => window.close());
});
laterButton.addEventListener('click', () => {
    // The app that handed it over hears so, and stops waiting.
    void Promise.all([chrome.storage.session.remove(PENDING_TASK), handoff ? updateHandoff(handoff, { status: 'declined' }) : undefined]).finally(() => window.close());
});

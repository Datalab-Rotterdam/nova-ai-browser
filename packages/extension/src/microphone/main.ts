// Asks for the microphone for dictation. The side panel cannot show Chrome's prompt; this page
// of the extension can, and what it is given holds for the side panel too.
import '../lib/theme.scss';
import markUrl from '../assets/nova-mark.svg?url';
import '../permission/permission.scss';
import { resolveLocale, systemLanguage, t, useLocale } from '../lib/i18n/core';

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
const words = t.panel.dictation;

document.title = words.pageTitle;
document.getElementById('title')!.textContent = words.pageTitle;
document.querySelector<HTMLElement>('.mark')!.style.setProperty('--mark-url', `url("${markUrl}")`);
const status = document.getElementById('status')!;
const retry = document.getElementById('retry') as HTMLButtonElement;
retry.textContent = words.pageRetry;

async function ask() {
    retry.hidden = true;
    status.textContent = words.pageAsk;
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of stream.getTracks()) track.stop();
        status.textContent = words.pageAllowed;
        setTimeout(() => window.close(), 1_500);
    } catch (problem) {
        const name = problem instanceof DOMException ? problem.name : '';
        status.textContent = name === 'NotFoundError' ? words.noMicrophone : words.pageDenied;
        retry.hidden = false;
    }
}

retry.addEventListener('click', () => void ask());
void ask();

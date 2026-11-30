import type { PermissionDecision } from '@datalabrotterdam/nova-ai-browser-protocol';
import '../lib/theme.scss';
import markUrl from '../assets/nova-mark.svg?url';
import './permission.scss';
import { resolveLocale, systemLanguage, t, useLocale } from '../lib/i18n/core';

const params = new URLSearchParams(location.search);
const id = params.get('id') ?? '';
const kind = params.get('kind') === 'agent' ? 'agent' : params.get('kind') === 'upload' ? 'upload' : params.get('kind') === 'action' ? 'action' : 'site';
const agent = params.get('agent') || '';
const origin = params.get('origin') ?? '';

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
const words = t.background.permission;

const title = document.getElementById('title')!;
const strong = document.createElement('strong');
const set = (elementId: string, text: string) => (document.getElementById(elementId)!.textContent = text);
if (kind === 'agent') {
    const name = agent || words.someAgent;
    strong.textContent = name;
    title.append(strong, ` ${t.panel.permission.agentTitle}`);
    set('explain', words.agentExplain);
    set('summary', words.firstRequest(params.get('summary') ?? ''));
    set('duration', words.agentDuration);
    document.title = words.agentTitle(name);
} else if (kind === 'upload') {
    const files = (params.get('files') ?? '').split('\n').filter(Boolean);
    strong.textContent = origin;
    title.append(words.upload(agent, files.length), strong, '?');
    set('explain', words.uploadExplain);
    set('summary', files.join('\n'));
    set('duration', words.uploadDuration);
    document.querySelector<HTMLElement>('button[data-decision="always"]')?.remove();
    document.title = words.uploadTitle(origin);
} else if (kind === 'action') {
    strong.textContent = origin;
    title.append(words.action(agent), strong, '?');
    set('explain', words.actionExplain);
    set('summary', params.get('element') ?? '');
    set('duration', words.actionDuration);
    document.querySelector<HTMLElement>('button[data-decision="always"]')?.remove();
    document.title = words.actionTitle(origin);
} else {
    strong.textContent = origin;
    title.append(words.site(agent), strong, '?');
    set('explain', words.siteExplain(agent));
    set('summary', params.get('summary') ?? '');
    set('duration', words.siteDuration);
    document.title = words.siteTitle(origin);
}
const labels = { once: t.common.allow, always: t.common.alwaysAllow, deny: t.common.deny } as Record<string, string>;
for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-decision]'))) {
    button.textContent = labels[button.dataset.decision ?? ''] ?? button.textContent;
}
document.querySelector<HTMLElement>('.mark')!.style.setProperty('--mark-url', `url("${markUrl}")`);

for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-decision]'))) {
    button.addEventListener('click', async () => {
        const decision = button.dataset.decision as PermissionDecision;
        await chrome.runtime.sendMessage({ type: 'permission/answer', id, decision });
        window.close();
    });
}

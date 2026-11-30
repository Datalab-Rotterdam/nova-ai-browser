<script lang="ts">
    import { onDestroy } from 'svelte';
    import { NO_SCHEDULE, shortcutProblem, slugifyName, type Schedule, type ScheduleKind, type Shortcut } from '@datalabrotterdam/nova-ai-browser-protocol';
    import { t } from '$lib/i18n/index.svelte';
    import { Card, Input } from '$lib/client-lib/components';
    import Button from '$lib/client-lib/components/actions/Button.svelte';
    import { saveSettings, type Settings } from '../lib/settings';
    import { loadShortcuts, onShortcutsChanged, runShortcutWindow, saveShortcuts } from '../lib/shortcuts';

    let { settings }: { settings: Settings } = $props();

    let shortcuts = $state<Shortcut[]>([]);
    void loadShortcuts().then((list) => (shortcuts = list));
    const stop = onShortcutsChanged((list) => (shortcuts = list));
    onDestroy(stop);

    const KINDS = $derived((['off', 'hourly', 'daily', 'weekly'] as ScheduleKind[]).map((value) => ({ value, label: t.settings.shortcuts.kinds[value] })));
    const DAYS = $derived(t.settings.shortcuts.days.map((label, index) => ({ value: String(index), label })));

    /** "Every day at 08:00", in the page's language (the protocol's describeSchedule is English). */
    function describeSchedule(schedule: Schedule): string {
        const words = t.settings.shortcuts;
        switch (schedule.kind) {
            case 'hourly': return words.describe.hourly(schedule.time.slice(3));
            case 'daily': return words.describe.daily(schedule.time);
            case 'weekly': return words.describe.weekly(words.days[schedule.weekday] ?? '', schedule.time);
            default: return words.kinds.off;
        }
    }

    /** The protocol's check, with its English sentence swapped for the page's language. */
    function problemOf(next: Shortcut): string | undefined {
        const english = shortcutProblem(next, shortcuts, next.id);
        if (!english) return undefined;
        const words = t.settings.shortcuts.problems;
        if (english.startsWith('Give it')) return words.name;
        if (english.startsWith('There is already')) return words.taken(next.name);
        if (english.startsWith('Write what')) return words.prompt;
        if (english.startsWith('The start page')) return words.start;
        if (english.startsWith('Pick a time')) return words.time;
        return english;
    }

    interface Draft {
        id: string;
        name: string;
        prompt: string;
        startUrl: string;
        schedule: Schedule;
    }

    let draft = $state<Draft | undefined>();
    let problem = $state<string | undefined>();
    let editing = $state(false);

    function create() {
        draft = { id: crypto.randomUUID(), name: '', prompt: '', startUrl: '', schedule: { ...NO_SCHEDULE } };
        editing = false;
        problem = undefined;
    }

    function edit(shortcut: Shortcut) {
        draft = { id: shortcut.id, name: shortcut.name, prompt: shortcut.prompt, startUrl: shortcut.startUrl ?? '', schedule: { ...shortcut.schedule } };
        editing = true;
        problem = undefined;
    }

    async function save() {
        if (!draft) return;
        const next: Shortcut = {
            id: draft.id,
            name: slugifyName(draft.name),
            prompt: draft.prompt.trim(),
            ...(draft.startUrl.trim() ? { startUrl: draft.startUrl.trim() } : {}),
            schedule: draft.schedule
        };
        problem = problemOf(next);
        if (problem) return;
        await saveShortcuts(editing ? shortcuts.map((shortcut) => (shortcut.id === next.id ? next : shortcut)) : [...shortcuts, next]);
        draft = undefined;
    }

    async function remove(shortcut: Shortcut) {
        await saveShortcuts(shortcuts.filter((other) => other.id !== shortcut.id));
    }

    const sorted = $derived([...shortcuts].sort((a, b) => a.name.localeCompare(b.name)));
</script>

<Card title={t.settings.shortcuts.title} description={t.settings.shortcuts.description}>
    <div class="body">
        {#if !draft}
            <div class="head">
                <Button variant="primary" onclick={create}><i class="bi bi-plus-lg" style="margin-right: 8px"></i>{t.settings.shortcuts.create}</Button>
            </div>
        {/if}

        {#if sorted.length === 0 && !draft}
            <p class="empty">{#each t.settings.shortcuts.empty.split('{example}') as part, index (index)}{#if index}<code>/morning-news</code>{/if}{part}{/each}</p>
        {/if}

        {#if sorted.length}
            <ul class="list">
                {#each sorted as shortcut (shortcut.id)}
                    <li>
                        <div class="info">
                            <strong>/{shortcut.name}</strong>
                            <span class="muted">{describeSchedule(shortcut.schedule)}{shortcut.startUrl ? ` · ${shortcut.startUrl}` : ''}</span>
                            <span class="prompt" title={shortcut.prompt}>{shortcut.prompt}</span>
                        </div>
                        <div class="actions">
                            <button class="icon" onclick={() => runShortcutWindow(shortcut.id)} title={t.settings.shortcuts.run} aria-label={t.settings.shortcuts.runLabel(shortcut.name)}><i class="bi bi-play-fill"></i></button>
                            <button class="icon" onclick={() => edit(shortcut)} title={t.common.edit} aria-label={t.settings.shortcuts.editLabel(shortcut.name)}><i class="bi bi-pencil"></i></button>
                            <button class="icon" onclick={() => remove(shortcut)} title={t.common.delete} aria-label={t.settings.shortcuts.deleteLabel(shortcut.name)}><i class="bi bi-trash"></i></button>
                        </div>
                    </li>
                {/each}
            </ul>
        {/if}
    </div>
</Card>

{#if draft}
    <Card title={editing ? t.settings.shortcuts.edit : t.settings.shortcuts.create}>
        <div class="body">
            <Input type="text" name="shortcut-name" label={t.settings.shortcuts.name} description={t.settings.shortcuts.nameHint} placeholder="morning-news" value={draft.name}
                   oninput={(e: Event) => draft && (draft.name = (e.currentTarget as HTMLInputElement).value)} />
            <Input type="textarea" name="shortcut-prompt" label={t.settings.shortcuts.prompt} placeholder={t.settings.shortcuts.promptPlaceholder} rows={4} value={draft.prompt}
                   oninput={(e: Event) => draft && (draft.prompt = (e.currentTarget as HTMLTextAreaElement).value)} />
            <Input type="text" name="shortcut-start" label={t.settings.shortcuts.start} description={t.settings.shortcuts.startHint} placeholder="https://example.com" value={draft.startUrl}
                   oninput={(e: Event) => draft && (draft.startUrl = (e.currentTarget as HTMLInputElement).value)} />
            <div class="schedule">
                <Input type="select" name="shortcut-schedule" label={t.settings.shortcuts.schedule} value={draft.schedule.kind} options={KINDS}
                       onchange={(e: Event) => draft && (draft.schedule.kind = (e.currentTarget as HTMLSelectElement).value as ScheduleKind)} />
                {#if draft.schedule.kind === 'weekly'}
                    <Input type="select" name="shortcut-weekday" label={t.settings.shortcuts.day} value={String(draft.schedule.weekday)} options={DAYS}
                           onchange={(e: Event) => draft && (draft.schedule.weekday = Number((e.currentTarget as HTMLSelectElement).value))} />
                {/if}
                {#if draft.schedule.kind !== 'off'}
                    <Input type="time" name="shortcut-time" label={draft.schedule.kind === 'hourly' ? t.settings.shortcuts.minute : t.settings.shortcuts.time} value={draft.schedule.time}
                           onchange={(e: Event) => draft && (draft.schedule.time = (e.currentTarget as HTMLInputElement).value)} />
                {/if}
            </div>
            {#if draft.schedule.kind !== 'off'}
                <p class="hint">{t.settings.shortcuts.scheduleHint}</p>
            {/if}
            {#if problem}<p class="error"><i class="bi bi-exclamation-circle" aria-hidden="true"></i> {problem}</p>{/if}
            <div class="head">
                <Button variant="primary" onclick={save}>{t.common.save}</Button>
                <Button variant="default" onclick={() => (draft = undefined)}>{t.common.cancel}</Button>
            </div>
        </div>
    </Card>
{/if}

<Card title={t.settings.shortcuts.notifications} description={t.settings.shortcuts.notificationsHint}>
    <div class="body">
        <Input type="checkbox" name="task-notifications" label={t.settings.shortcuts.notify} value={settings.taskNotifications}
               onchange={(e: Event) => saveSettings({ taskNotifications: (e.currentTarget as HTMLInputElement).checked })} />
    </div>
</Card>

<style lang="scss">
  .body {
    display: grid;
    gap: 12px;
  }

  .head {
    display: flex;
    gap: 8px;
  }

  .list {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 12px;
      border: 1px solid var(--color-border-primary);
      border-radius: 8px;
    }
  }

  .info {
    display: grid;
    min-width: 0;
    gap: 2px;
  }

  .muted,
  .empty,
  .hint {
    margin: 0;
    color: var(--color-text-muted);
  }

  .prompt {
    overflow: hidden;
    color: var(--color-text-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .actions {
    display: flex;
    gap: 4px;
  }

  .icon {
    padding: 6px 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--color-text-secondary);
    cursor: pointer;

    &:hover {
      background: var(--color-primary-soft);
      color: var(--color-text-primary);
    }
  }

  .schedule {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }

  .error {
    display: flex;
    gap: 6px;
    margin: 0;
    padding: 6px 8px;
    border: 1px solid var(--nova-error-border, var(--color-danger));
    border-radius: 4px;
    background: var(--nova-error-bg, transparent);
  }
</style>

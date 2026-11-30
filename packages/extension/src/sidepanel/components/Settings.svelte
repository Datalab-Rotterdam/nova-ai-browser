<script lang="ts">
    import { modelCapabilities, parsePattern, SITE_RULE_BEHAVIORS, type SiteRule, type SiteRuleBehavior } from '@datalabrotterdam/nova-ai-browser-protocol';
    import type { ModelResponse } from '@datalabrotterdam/nova-sdk';
    import { DEFAULT_BASE_URL, PERMISSION_OPTIONS, saveSettings, type Settings } from '../../lib/settings';
    import { DEV_TOOLS, PAGE_SCRIPTS } from '../../lib/build';
    import { Card, Input } from '$lib/client-lib/components';
    import Button from '$lib/client-lib/components/actions/Button.svelte';
    import ExternalAgents from './ExternalAgents.svelte';
    import Icon from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';

    interface Props {
        settings: Settings;
        models: ModelResponse[];
        modelsError?: string;
        onreloadmodels: () => void;
        /** Which page of the settings to show. */
        page: 'general' | 'permissions' | 'agents' | 'advanced';
    }

    let { settings, models, modelsError, onreloadmodels, page }: Props = $props();
    let sites = $state<Record<string, string>>({});

    async function loadSites() {
        sites = ((await chrome.storage.local.get('sitePermissions')).sitePermissions ?? {}) as Record<string, string>;
    }
    void loadSites();

    async function removeSite(origin: string) {
        const next = { ...sites };
        delete next[origin];
        await chrome.storage.local.set({ sitePermissions: next });
        sites = next;
    }

    let newPattern = $state('');
    let newBehavior = $state<SiteRuleBehavior>('ask-actions');
    let ruleError = $state<string | undefined>();

    async function addRule() {
        const pattern = newPattern.trim();
        if (!parsePattern(pattern)) {
            ruleError = t.settings.rules.invalid;
            return;
        }
        if (settings.siteRules.some((rule) => rule.pattern.toLowerCase() === pattern.toLowerCase())) {
            ruleError = t.settings.rules.duplicate;
            return;
        }
        ruleError = undefined;
        await saveSettings({ siteRules: [...settings.siteRules, { id: crypto.randomUUID(), pattern, behavior: newBehavior }] });
        newPattern = '';
    }

    const changeRule = (rule: SiteRule, behavior: SiteRuleBehavior) =>
        saveSettings({ siteRules: settings.siteRules.map((other) => (other.id === rule.id ? { ...other, behavior } : other)) });

    const removeRule = (rule: SiteRule) => saveSettings({ siteRules: settings.siteRules.filter((other) => other.id !== rule.id) });

    function label(model: ModelResponse): string {
        const caps = modelCapabilities(model);
        const notes = [caps.imageInput ? t.settings.model.canSee : '', caps.toolCalling ? '' : t.settings.model.noBrowser].filter(Boolean).join(', ');
        return `${model.name ?? model.id}${notes ? ` (${notes})` : ''}`;
    }

    const VISION_OPTIONS = $derived<Array<{ value: Settings['vision']; label: string; hint: string }>>([
        { value: 'auto', label: t.settings.vision.auto, hint: t.settings.vision.autoHint },
        { value: 'on', label: t.settings.vision.on, hint: t.settings.vision.onHint },
        { value: 'off', label: t.settings.vision.off, hint: t.settings.vision.offHint }
    ]);
    const LANGUAGE_OPTIONS = $derived<Array<{ value: Settings['language']; label: string }>>([
        { value: 'system', label: t.settings.language.system },
        { value: 'en', label: t.settings.language.en },
        { value: 'nl', label: t.settings.language.nl }
    ]);
    const behaviors = $derived(SITE_RULE_BEHAVIORS.map((option) => ({ value: option.value, label: t.settings.rules.behaviors[option.value]?.label ?? option.label, hint: t.settings.rules.behaviors[option.value]?.hint ?? option.hint })));

    const modelOptions = $derived(models.map((model) => ({ value: model.id, label: label(model) })));
    const siteEntries = $derived(Object.entries(sites).sort(([a], [b]) => a.localeCompare(b)));
</script>

<div class="settings">
    {#if page === 'general'}
        <Card title={t.settings.language.title} description={t.settings.language.description}>
            <div class="body">
                <Input type="select" name="language" label={t.settings.language.label} value={settings.language} options={LANGUAGE_OPTIONS}
                       onchange={(e: Event) => saveSettings({ language: (e.currentTarget as HTMLSelectElement).value as Settings['language'] })} />
            </div>
        </Card>

        <Card title={t.settings.model.title} description={t.settings.model.description}>
<div class="body">
            <div class="row">
                <div class="grow">
                    <Input type="select" name="model" label={t.settings.model.label} value={settings.model} options={modelOptions} placeholder={models.length ? t.settings.model.pick : t.settings.model.noneLoaded}
                           disabled={!models.length} onchange={(e: Event) => saveSettings({ model: (e.currentTarget as HTMLSelectElement).value })} />
                </div>
                <button class="nova-icon-button" onclick={onreloadmodels} title={t.settings.model.reload} aria-label={t.settings.model.reload}><Icon icon="arrow-clockwise" /></button>
            </div>
            {#if modelsError}
                <p class="error"><Icon icon="exclamation-triangle" />{modelsError}</p>
            {/if}
        </div>
</Card>

        <Card title={t.settings.readOnly.title} description={t.settings.readOnly.description}>
            <div class="body">
                <Input type="checkbox" name="read-only" label={t.settings.readOnly.label} value={settings.readOnly}
                       onchange={(e: Event) => saveSettings({ readOnly: (e.currentTarget as HTMLInputElement).checked })} />
            </div>
        </Card>

        <Card title={t.settings.vision.title} description={t.settings.vision.description}>
<div class="body">
            <fieldset class="choices">
                <legend class="sr-only">{t.settings.vision.legend}</legend>
                {#each VISION_OPTIONS as option (option.value)}
                    <label class="choice">
                        <input type="radio" name="vision" value={option.value} checked={settings.vision === option.value}
                               onchange={() => saveSettings({ vision: option.value })} />
                        <span class="text">
                            <span class="name">{option.label}</span>
                            <span class="hint">{option.hint}</span>
                        </span>
                    </label>
                {/each}
            </fieldset>
        </div>
</Card>
    {:else if page === 'permissions'}
        <Card title={t.settings.websites.title} description={t.settings.websites.description}>
<div class="body">
            <fieldset class="choices">
                <legend class="sr-only">{t.settings.websites.description}</legend>
                {#each PERMISSION_OPTIONS as option (option.mode)}
                    <label class="choice" class:warn={option.mode === 'autoAll'}>
                        <input type="radio" name="approval-mode" value={option.mode} checked={settings.approvalMode === option.mode}
                               onchange={() => saveSettings({ approvalMode: option.mode })} />
                        <Icon icon={option.icon} />
                        <span class="text">
                            <span class="name">{t.panel.permissions[option.mode]}</span>
                            <span class="hint">{option.mode === 'ask' ? t.panel.permissions.askHint : t.panel.permissions.autoAllHint}</span>
                        </span>
                    </label>
                {/each}
            </fieldset>
        </div>
</Card>

        <Card title={t.settings.rules.title} description={t.settings.rules.description}>
            <div class="body">
                {#if settings.siteRules.length === 0}
                    <p class="empty">{t.settings.rules.empty}</p>
                {:else}
                    <ul class="rules">
                        {#each settings.siteRules as rule (rule.id)}
                            <li>
                                <span class="origin" title={rule.pattern}>{rule.pattern}</span>
                                <select class="nova-input behavior" aria-label={t.settings.rules.ruleFor(rule.pattern)} value={rule.behavior}
                                        onchange={(e) => changeRule(rule, e.currentTarget.value as SiteRuleBehavior)}>
                                    {#each behaviors as option (option.value)}
                                        <option value={option.value} title={option.hint}>{option.label}</option>
                                    {/each}
                                </select>
                                <button class="nova-icon-button" onclick={() => removeRule(rule)} title={t.settings.rules.remove} aria-label={t.settings.rules.removeFor(rule.pattern)}><Icon icon="x-lg" /></button>
                            </li>
                        {/each}
                    </ul>
                {/if}
                <div class="add-rule">
                    <div class="grow">
                        <Input type="text" name="rule-pattern" label={t.settings.rules.website} placeholder={t.settings.rules.placeholder} value={newPattern}
                               oninput={(e: Event) => (newPattern = (e.currentTarget as HTMLInputElement).value)}
                               onkeydown={(e: KeyboardEvent) => { if (e.key === 'Enter') void addRule(); }} />
                    </div>
                    <div>
                        <Input type="select" name="rule-behavior" label={t.settings.rules.rule} value={newBehavior} options={behaviors.map((option) => ({ value: option.value, label: option.label }))}
                               onchange={(e: Event) => (newBehavior = (e.currentTarget as HTMLSelectElement).value as SiteRuleBehavior)} />
                    </div>
                    <Button variant="primary" onclick={addRule}>{t.settings.rules.add}</Button>
                </div>
                {#if ruleError}<p class="error"><Icon icon="exclamation-triangle" />{ruleError}</p>{/if}
                <p class="hint">{behaviors.find((option) => option.value === newBehavior)?.hint}
                    {#each t.settings.rules.scope.split('{pattern}') as part, index (index)}{#if index}<code>*.example.com</code>{/if}{part}{/each}</p>
            </div>
        </Card>

        <Card title={t.settings.remembered.title} description={t.settings.remembered.description}>
<div class="body">
            {#if siteEntries.length === 0}
                <p class="empty">{t.settings.remembered.empty}</p>
            {:else}
                <ul class="sites">
                    {#each siteEntries as [origin, decision] (origin)}
                        <li>
                            <span class="mark" class:allowed={decision === 'always'} class:blocked={decision !== 'always'}><Icon icon={decision === 'always' ? 'check-circle' : 'slash-circle'} /></span>
                            <span class="origin" title={origin}>{origin}</span>
                            <span class="badge">{decision === 'always' ? t.settings.remembered.allowed : t.settings.remembered.blocked}</span>
                            <button class="nova-icon-button" onclick={() => removeSite(origin)} title={t.settings.remembered.forget} aria-label={t.settings.remembered.forgetLabel(origin)}><Icon icon="x-lg" /></button>
                        </li>
                    {/each}
                </ul>
            {/if}
        </div>
</Card>
    {:else if page === 'agents'}
        <ExternalAgents {settings} />
    {:else}
        <Card title={t.settings.advanced.title}>
<div class="body">
            {#if PAGE_SCRIPTS}
                <Input type="checkbox" name="allow-javascript" label={t.settings.advanced.scripts} description={t.settings.advanced.scriptsHint} value={settings.allowJavascript}
                       onchange={(e: Event) => saveSettings({ allowJavascript: (e.currentTarget as HTMLInputElement).checked })} />
            {/if}

            <Input type="checkbox" name="show-cursor" label={t.settings.advanced.cursor} value={settings.showCursorInScreenshots}
                   onchange={(e: Event) => saveSettings({ showCursorInScreenshots: (e.currentTarget as HTMLInputElement).checked })} />

            <Input type="number" name="max-rounds" label={t.settings.advanced.steps} description={t.settings.advanced.stepsHint} min="1" max="200" value={settings.maxRounds}
                   onchange={(e: Event) => saveSettings({ maxRounds: Math.max(1, Number((e.currentTarget as HTMLInputElement).value) || 40) })} />

            <Input type="text" name="base-url" label={t.settings.advanced.server} description={t.settings.advanced.serverHint} value={settings.baseUrl}
                   onchange={(e: Event) => saveSettings({ baseUrl: (e.currentTarget as HTMLInputElement).value.trim() || DEFAULT_BASE_URL })} />
        </div>
</Card>

        {#if DEV_TOOLS}
            <Card title={t.settings.advanced.developer} description={t.settings.advanced.developerHint}>
                <div class="body">
                    <Input type="checkbox" name="developer-tools" label={t.settings.advanced.toolTester} description={t.settings.advanced.toolTesterHint} value={settings.developerTools}
                           onchange={(e: Event) => saveSettings({ developerTools: (e.currentTarget as HTMLInputElement).checked })} />
                </div>
            </Card>
        {/if}
    {/if}
</div>

<style lang="scss">
  .body {
    display: grid;
    gap: 8px;
  }

  .settings {
    display: grid;
    gap: 16px;
  }

  .rules {
    display: grid;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .origin {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .behavior {
      width: auto;
    }
  }

  .add-rule {
    display: flex;
    align-items: flex-end;
    flex-wrap: wrap;
    gap: 8px;
  }

  .empty {
    color: var(--nova-muted);
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .narrow {
    max-width: 120px;
  }

  label {
    margin-top: 6px;
  }

  p {
    margin: 0;
  }

  .check {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 8px;
    margin-top: 4px;

    input {
      margin: 0;
      accent-color: var(--nova-button-bg);
    }
  }

  /* Hints under a checkbox line up with its text. */
  .indent {
    padding-left: 21px;
  }

  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: 2px;
    padding: 0;
  }

  .choices {
    display: grid;
    gap: 2px;
  }

  .choice {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 0;
    padding: 6px 8px;
    border: 1px solid transparent;
    border-radius: var(--nova-radius);
    cursor: pointer;

    &:hover {
      background: var(--nova-hover);
    }

    &:has(input:checked) {
      border-color: var(--nova-subtle-border, var(--nova-border));
      background: var(--nova-hover);
    }

    input {
      margin: 2px 0 0;
      accent-color: var(--nova-button-bg);
    }

    > :global(.icon) {
      margin-top: 1px;
      color: var(--nova-muted);
    }

    &.warn > :global(.icon) {
      color: var(--nova-warning);
    }
  }

  .text {
    display: grid;
    flex: 1;
    min-width: 0;
    gap: 1px;
  }

  .name {
    font-weight: 600;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .grow {
    flex: 1;
    min-width: 0;
  }

  .account .status {
    color: var(--nova-success);
  }

  .nova-button.inline {
    width: auto;
    padding: 2px 10px;
  }

  .hint {
    color: var(--nova-muted);
    font-size: 0.92em;
  }

  .sub {
    margin-top: 8px;
  }

  .error {
    display: flex;
    gap: 6px;
    padding: 6px 8px;
    border: 1px solid var(--nova-error-border);
    border-radius: 2px;
    background: var(--nova-error-bg);
    overflow-wrap: anywhere;

    :global(.icon) {
      color: var(--nova-error);
    }
  }

  details[open] {
    display: grid;
    gap: 6px;
  }

  summary {
    color: var(--nova-muted);
    font-size: 0.85em;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    cursor: pointer;

    &:hover {
      color: var(--nova-fg);
    }
  }

  .link-row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    margin-top: 4px;
    padding: 6px 8px;
    border: 1px solid var(--nova-subtle-border, var(--nova-border));
    border-radius: var(--nova-radius);
    background: transparent;
    color: var(--nova-fg);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      background: var(--nova-hover);
    }

    > .mark {
      color: var(--nova-muted);
    }
  }

  .sites {
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 2px 0;
      color: var(--nova-muted);
    }

    .allowed {
      color: var(--nova-success);
    }

    .blocked {
      color: var(--nova-error);
    }
  }

  .origin {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--nova-fg);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .badge {
    padding: 0 6px;
    border-radius: 10px;
    background: var(--nova-badge-bg);
    color: var(--nova-badge-fg);
    font-size: 0.85em;
  }

  @media (forced-colors: active) {
    .choice:has(input:checked) {
      border-color: Highlight;
    }
  }
</style>

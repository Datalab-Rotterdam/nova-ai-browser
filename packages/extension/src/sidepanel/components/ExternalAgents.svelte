<script lang="ts">
    import { onDestroy } from 'svelte';
    import { Card, Input } from '$lib/client-lib/components';
    import Icon, { type Icons } from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';
    import { saveSettings, type Settings } from '../../lib/settings';
    import type { HostStatus } from '../../background/native';
    import { agentApprovals, forgetAgent, SESSION_ALLOWED, SESSION_DENIED, sessionList, storeAgentApproval, type AgentApproval } from '../../lib/agentApprovals';

    interface AgentRow {
        id: string;
        name: string;
        state: 'always' | 'session' | 'blocked' | 'denied';
    }

    let { settings }: { settings: Settings } = $props();

    let status = $state<HostStatus>({ state: 'disconnected' });
    let copied = $state<string | undefined>();

    const INSTALL = 'npx @datalabrotterdam/nova-ai-browser-host install';
    const MCP = 'npx -y -p @datalabrotterdam/nova-ai-browser-host nova-ai-browser-mcp';
    const snippets = [
        { id: 'skill', label: '', text: `${INSTALL} --skills claude,codex` },
        { id: 'claude', label: 'Claude Code', text: `claude mcp add nova-browser -- ${MCP}` },
        {
            id: 'vscode',
            label: 'VS Code (.vscode/mcp.json)',
            text: JSON.stringify({ servers: { 'nova-browser': { type: 'stdio', command: 'npx', args: ['-y', '-p', '@datalabrotterdam/nova-ai-browser-host', 'nova-ai-browser-mcp'] } } }, null, 2)
        }
    ];

    const LABELS: Record<HostStatus['state'], Icons> = {
        connected: 'check-circle',
        connecting: 'arrow-repeat',
        'not-installed': 'exclamation-triangle',
        disconnected: 'plug',
        disabled: 'slash-circle'
    };
    /** A snippet's label; the skill's is a sentence, so it is translated. */
    const snippetLabel = (snippet: { id: string; label: string }) => (snippet.id === 'skill' ? t.settings.agents.skill : snippet.label);

    let agents = $state<AgentRow[]>([]);

    async function refresh() {
        status = ((await chrome.storage.session.get('hostStatus')).hostStatus as HostStatus | undefined) ?? { state: 'disconnected' };
        const stored = await agentApprovals();
        const names = (((await chrome.storage.session.get('agentNames')).agentNames ?? {}) as Record<string, string>);
        const rows = new Map<string, AgentRow>();
        for (const [id, approval] of Object.entries(stored) as Array<[string, AgentApproval]>) {
            rows.set(id, { id, name: approval.name, state: approval.decision === 'always' ? 'always' : 'blocked' });
        }
        for (const id of await sessionList(SESSION_ALLOWED)) if (!rows.has(id)) rows.set(id, { id, name: names[id] ?? id, state: 'session' });
        for (const id of await sessionList(SESSION_DENIED)) if (!rows.has(id)) rows.set(id, { id, name: names[id] ?? id, state: 'denied' });
        agents = [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
    }
    const listener = (_changes: Record<string, chrome.storage.StorageChange>) => void refresh();
    chrome.storage.onChanged.addListener(listener);
    onDestroy(() => chrome.storage.onChanged.removeListener(listener));
    void refresh();

    async function copy(id: string, text: string) {
        await navigator.clipboard.writeText(text);
        copied = id;
        setTimeout(() => (copied = undefined), 1200);
    }

    async function block(agent: AgentRow) {
        await storeAgentApproval(agent.id, { name: agent.name, decision: 'deny', decidedAt: new Date().toISOString() });
    }

    const STATES: Record<AgentRow['state'], Icons> = {
        always: 'check-circle',
        session: 'check-circle',
        blocked: 'slash-circle',
        denied: 'slash-circle'
    };

    async function reconnect() {
        await chrome.runtime.sendMessage({ type: 'host/connect' });
    }

    const label = $derived({ icon: LABELS[status.state], text: t.settings.agents.status[status.state] });
</script>

<Card title={t.settings.agents.title} description={t.settings.agents.description}>
<div class="body">
    <Input type="checkbox" name="external-agents" label={t.settings.agents.toggle} description={t.settings.agents.toggleHint} value={settings.externalAgents}
               onchange={(e: Event) => saveSettings({ externalAgents: (e.currentTarget as HTMLInputElement).checked })} />

    {#if settings.externalAgents}
        <div class={`status ${status.state}`}>
            <span class="lead"><Icon icon={label.icon} spin={status.state === 'connecting'} /></span>
            <span class="grow">{label.text}{status.version ? t.settings.agents.host(status.version) : ''}</span>
            <button class="nova-icon-button" title={t.settings.agents.reconnect} aria-label={t.settings.agents.reconnectLabel} onclick={reconnect}><Icon icon="arrow-clockwise" /></button>
        </div>
        {#if status.error && status.state !== 'connected'}
            <p class="hint error-detail">{t.settings.agents.browserSays} <code>{status.error}</code></p>
        {/if}

        <div class="snippet-label">{t.settings.agents.apps}</div>
        {#if agents.length}
            <ul class="agents">
                {#each agents as agent (agent.id)}
                    <li class={agent.state}>
                        <span class="lead"><Icon icon={STATES[agent.state]} /></span>
                        <span class="agent-name">{agent.name}</span>
                        <span class="agent-state">{t.settings.agents.states[agent.state]}</span>
                        {#if agent.state === 'always' || agent.state === 'session'}
                            <button class="nova-icon-button" title={t.settings.agents.block} aria-label={t.settings.agents.blockLabel(agent.name)} onclick={() => block(agent)}><Icon icon="slash-circle" /></button>
                        {/if}
                        <button class="nova-icon-button" title={t.settings.agents.forget} aria-label={t.settings.agents.forgetLabel(agent.name)} onclick={() => forgetAgent(agent.id)}><Icon icon="x-lg" /></button>
                    </li>
                {/each}
            </ul>
        {:else}
            <p class="hint">{t.settings.agents.none}</p>
        {/if}

        {#if status.state === 'not-installed'}
            <p class="hint">{t.settings.agents.install}</p>
            <div class="snippet">
                <code>{INSTALL}</code>
                <button class="nova-icon-button" title={t.common.copy} aria-label={t.settings.agents.copyInstall} onclick={() => copy('install', INSTALL)}><Icon icon={copied === 'install' ? 'check-lg' : 'clipboard'} /></button>
            </div>
        {:else}
            <details>
                <summary>{t.settings.agents.setUp}</summary>
                <p class="hint">{#each t.settings.agents.setUpHint.split('{skill}') as part, index (index)}{#if index}<code>nova-browser</code>{/if}{part}{/each}</p>
                {#each snippets as snippet (snippet.id)}
                    <div class="snippet-label">{snippetLabel(snippet)}</div>
                    <div class="snippet">
                        <code>{snippet.text}</code>
                        <button class="nova-icon-button" title={t.common.copy} aria-label={t.settings.agents.copyConfig(snippetLabel(snippet))} onclick={() => copy(snippet.id, snippet.text)}><Icon icon={copied === snippet.id ? 'check-lg' : 'clipboard'} /></button>
                    </div>
                {/each}
            </details>
        {/if}
    {/if}
</div>
</Card>

<style lang="scss">
  .body {
    display: grid;
    gap: 8px;
  }

  .check {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 8px;

    input {
      margin: 0;
      accent-color: var(--nova-button-bg);
    }
  }

  .status {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--nova-muted);

    &.connected .lead {
      color: var(--nova-success);
    }

    &.not-installed .lead {
      color: var(--nova-warning);
    }
  }

  .grow {
    flex: 1;
    color: var(--nova-fg);
  }

  .hint,
  .snippet-label {
    margin: 0;
    color: var(--nova-muted);
  }

  .hint {
    font-size: 0.92em;
  }

  /* Hints under a checkbox line up with its text. */
  .indent {
    padding-left: 21px;
  }

  details[open] {
    display: grid;
    gap: 6px;
  }

  summary {
    color: var(--nova-muted);
    cursor: pointer;

    &:hover {
      color: var(--nova-fg);
    }
  }

  .snippet-label {
    margin-top: 4px;
    font-size: 0.92em;
  }

  .agents {
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 2px 0;
    }

    .always .lead,
    .session .lead {
      color: var(--nova-success);
    }

    .blocked .lead,
    .denied .lead {
      color: var(--nova-error);
    }
  }

  .agent-name {
    font-weight: 600;
  }

  .agent-state {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--nova-muted);
    font-size: 0.92em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .snippet {
    position: relative;
    display: flex;
    align-items: flex-start;
    gap: 4px;
    padding: 4px 4px 4px 8px;
    border: 1px solid var(--nova-subtle-border);
    border-radius: var(--nova-radius);
    background: var(--nova-code-bg);

    code {
      flex: 1;
      min-width: 0;
      font-size: 0.9em;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  }
</style>

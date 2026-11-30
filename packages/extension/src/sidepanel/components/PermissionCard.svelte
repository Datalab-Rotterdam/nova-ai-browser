<script lang="ts">
    // Styled like a tool call awaiting approval in Nova AI Desktop.
    import Icon from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';
    interface Props {
        subject: 'site' | 'agent' | 'upload' | 'action';
        /** The site's origin or the agent's name. */
        target: string;
        /** External agent behind a site request, if any. */
        agent?: string;
        /** Upload prompts: the absolute paths of the files. */
        files?: string[];
        summary: string;
        answered?: string;
        onanswer: (decision: 'once' | 'always' | 'deny') => void;
    }

    let { subject, target, agent, files = [], summary, answered, onanswer }: Props = $props();
</script>

<div class="tool" class:awaiting={!answered} role="group" aria-label={subject === 'agent' ? t.panel.permission.agentLabel(target) : subject === 'upload' ? t.panel.permission.uploadLabel(target) : subject === 'action' ? t.panel.permission.actionLabel(target) : t.panel.permission.siteLabel(target)}>
    <div class="summary">
        <Icon class="status-icon" icon={answered ? 'check2-circle' : subject === 'agent' ? 'plug' : subject === 'upload' ? 'cloud-upload' : subject === 'action' ? 'exclamation-triangle' : 'shield-exclamation'} />
        {#if subject === 'agent'}
            <span class="title"><strong>{target}</strong> {t.panel.permission.agentTitle}</span>
        {:else if subject === 'upload'}
            <span class="title">{t.panel.permission.upload(agent, files.length)} <strong>{target}</strong>?</span>
        {:else if subject === 'action'}
            <span class="title">{t.panel.permission.action(agent)} <strong>{target}</strong>?</span>
        {:else}
            <span class="title">{t.panel.permission.site(agent)} <strong>{target}</strong>?</span>
        {/if}
    </div>
    <div class="approval">
        {#if subject === 'agent'}
            <p class="explain">{t.panel.permission.agentExplain}</p>
            <code class="command">{t.panel.permission.firstRequest(summary)}</code>
        {:else if subject === 'upload'}
            <p class="explain">{t.panel.permission.uploadExplain(files.length)}</p>
            <code class="command">{files.join('\n')}</code>
        {:else if subject === 'action'}
            <p class="explain">{t.panel.permission.actionExplain}</p>
            <code class="command">{summary}</code>
        {:else}
            <code class="command">{summary}</code>
        {/if}
        {#if answered}
            <p class="answered">{answered}</p>
        {:else}
            <div class="buttons">
                <button class="nova-button" onclick={() => onanswer('once')}>{t.common.allow}</button>
                {#if subject !== 'upload' && subject !== 'action'}
                    <button class="nova-button secondary" onclick={() => onanswer('always')} title={subject === 'agent' ? t.panel.permission.alwaysAgent(target) : t.panel.permission.alwaysSite(target)}>{t.common.alwaysAllow}</button>
                {/if}
                <button class="nova-button secondary" onclick={() => onanswer('deny')}>{t.common.deny}</button>
            </div>
            <p class="hint">{subject === 'agent' ? t.panel.permission.agentDuration : subject === 'upload' ? t.panel.permission.uploadDuration : subject === 'action' ? t.panel.permission.actionDuration : t.panel.permission.siteDuration}</p>
        {/if}
    </div>
</div>

<style lang="scss">
  .tool {
    border: 1px solid var(--color-border-primary);
    border-radius: 0.9rem;
    background: var(--color-background-secondary);
    font-size: 0.88rem;

    &.awaiting {
      border-color: color-mix(in srgb, var(--color-primary) 55%, var(--color-border-primary));
    }
  }

  .summary {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.6rem 0.85rem 0.3rem;
  }

  .title {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .summary :global(.status-icon) {
    flex: none;
    color: var(--nova-muted);
  }

  .awaiting :global(.status-icon) {
    color: var(--nova-focus);
  }

  .approval {
    display: grid;
    gap: 0.6rem;
    padding: 0.2rem 0.85rem 0.75rem;
  }

  .explain {
    color: var(--color-text-secondary);
  }

  .command {
    display: block;
    padding: 0.4rem 0.55rem;
    border-radius: 0.4rem;
    background: var(--color-background-tertiary);
    color: var(--color-text-secondary);
    font-family: var(--nova-mono);
    font-size: 0.78rem;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .buttons {
    display: flex;
    gap: 6px;

    .nova-button {
      width: auto;
      flex: 1 1 auto;
      padding: 0.25rem 0.6rem;
      border-radius: 0.5rem;
    }
  }

  .answered,
  .hint {
    color: var(--nova-muted);
    font-size: 0.92em;
  }
</style>

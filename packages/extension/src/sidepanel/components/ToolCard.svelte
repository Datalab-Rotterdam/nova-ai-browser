<script lang="ts">
    /**
     * A tool call as one line: status, what it did and its main argument, as Nova AI Desktop's
     * ToolStep. Screenshots show as thumbnails under it; expanded, it shows the input and output.
     */
    import { resultText, type ToolResult } from '@datalabrotterdam/nova-ai-browser-protocol';
    import Icon from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';
    import { openImage } from '../viewer.svelte';
    import { toolDetail, toolIcon, toolTitle } from './toolLabels';

    interface Props {
        name: string;
        args: Record<string, unknown>;
        result?: ToolResult;
    }

    let { name, args, result }: Props = $props();
    let expanded = $state(false);

    const title = $derived(toolTitle(name, args));
    const detail = $derived(toolDetail(name, args));
    const status = $derived(!result ? 'running' : result.isError ? 'error' : 'done');
    // A full-resolution userImage (e.g. a full-page screenshot) replaces the model's scaled copy.
    const image = $derived(result?.userImage?.type === 'image' ? result.userImage : result?.content.find((block) => block.type === 'image'));
    const userImage = $derived(result?.userImage?.type === 'image' ? result.userImage : undefined);
    const output = $derived(result ? resultText(result).replace(/\[image [^\]]+\]/g, '').trim() : '');
    const imageSrc = $derived(image?.type === 'image' ? `data:${image.mimeType};base64,${image.data}` : '');
    const imageName = $derived(userImage ? t.steps.fullPageScreenshot : t.steps.screenshot);
    const input = $derived(JSON.stringify(Object.fromEntries(Object.entries(args).filter(([key]) => key !== 'tabId')), null, 2));
</script>

<div class={`step ${status}`}>
    <button class="summary" onclick={() => (expanded = !expanded)} aria-expanded={expanded}>
        <span class="status" aria-hidden="true">
            {#if status === 'running'}<span class="nova-spinner"></span>
            {:else}<Icon icon={status === 'done' ? 'check2' : 'x-lg'} />{/if}
        </span>
        <Icon icon={toolIcon(name, args)} />
        <span class="title" class:nova-working={status === 'running'}>{title}</span>
        {#if detail}<span class="detail">{detail}</span>{/if}
        <span class="chevron"><Icon icon={expanded ? 'chevron-up' : 'chevron-down'} /></span>
    </button>

    {#if imageSrc}
        <div class="images">
            <button class="shot-button" type="button" aria-label={t.steps.open(imageName)} title={t.steps.zoomHint} onclick={() => openImage(imageSrc, imageName)}>
                <img src={imageSrc} alt={userImage ? t.steps.fullShotAlt : t.steps.shotAlt} />
            </button>
        </div>
        {#if userImage}
            <p class="note">
                <span>{userImage.note}</span>
                <a href={imageSrc} download="nova-full-page.jpg">{t.steps.save}</a>
            </p>
        {/if}
    {/if}

    {#if status === 'error' && !expanded && output}
        <p class="error-text">{output.slice(0, 300)}</p>
    {/if}

    {#if expanded}
        <div class="body">
            <div class="label">{t.steps.input}</div>
            <pre>{input}</pre>
            {#if output}
                <div class="label">{t.steps.output}</div>
                <pre>{output.length > 8000 ? `${output.slice(0, 8000)}\n…` : output}</pre>
            {/if}
        </div>
    {/if}
</div>

<style lang="scss">
  .step {
    min-width: 0;
  }

  .summary {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    width: 100%;
    min-width: 0;
    padding: 0.15rem 0;
    border: 0;
    background: none;
    color: var(--color-text-muted);
    font: inherit;
    font-size: 0.82rem;
    text-align: left;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      color: var(--color-text-primary);
    }
  }

  .status {
    display: grid;
    place-items: center;
    width: 0.9rem;
    flex: none;
  }

  .done .status {
    color: var(--color-success);
  }

  .error .status {
    color: var(--color-danger);
  }

  .title {
    flex: none;
  }

  .detail {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--color-text-secondary);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.78rem;
  }

  .chevron {
    display: grid;
    flex: none;
    margin-left: auto;
    font-size: 0.7rem;
    opacity: 0;
  }

  .summary:hover .chevron,
  .summary:focus-visible .chevron,
  .summary[aria-expanded='true'] .chevron {
    opacity: 1;
  }

  .images {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0.25rem 0 0.4rem 1.35rem;

    button {
      padding: 0;
      border: 1px solid var(--color-border-primary);
      border-radius: 0.45rem;
      background: none;
      overflow: hidden;
      cursor: zoom-in;
    }

    img {
      display: block;
      width: auto;
      height: 6rem;
      max-width: 12rem;
      object-fit: cover;
      object-position: top left;
    }
  }

  .note {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
    margin: 0 0 0.4rem 1.35rem;
    color: var(--color-text-muted);
    font-size: 0.75rem;

    a {
      flex: none;
      margin-left: auto;
      color: var(--color-primary);
    }
  }

  .error-text {
    margin: 0 0 0.25rem 1.35rem;
    color: var(--color-danger);
    font-size: 0.78rem;
    overflow-wrap: anywhere;
  }

  .body {
    display: grid;
    gap: 0.25rem;
    margin: 0.2rem 0 0.5rem 0.4rem;
    padding: 0.1rem 0 0.1rem 0.85rem;
    border-left: 2px solid var(--color-border-primary);
    color: var(--color-text-muted);
    font-size: 0.8rem;
  }

  .label {
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }

  pre {
    max-height: 20rem;
    margin: 0;
    padding: 0.4rem 0.55rem;
    overflow: auto;
    border-radius: 0.4rem;
    background: var(--color-background-tertiary);
    color: var(--color-text-secondary);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.75rem;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>

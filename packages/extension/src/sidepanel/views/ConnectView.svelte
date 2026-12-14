<script lang="ts">
    /**
     * Connecting Nova, as Nova AI Desktop's connect screen: sign in with the Nova account, or
     * create an API key and paste it.
     */
    import Button from '$lib/client-lib/components/actions/Button.svelte';
    import Icon from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';
    import markUrl from '../../assets/nova-mark.svg?url';

    let { busy, error, signInError, onConnect, onSignIn, onBack }: {
        busy: boolean;
        error?: string;
        /** Why signing in with Nova did not work. */
        signInError?: string;
        onConnect: (apiKey: string) => void;
        onSignIn: () => void;
        onBack: () => void;
    } = $props();

    let apiKey = $state('');
    let reveal = $state(false);

    // The same scopes as Nova AI Desktop asks for, so one key works in both.
    const apiKeyUrl =
        'https://platform.nova.datalabrotterdam.nl/dashboard/api-keys?name=Nova%20AI%20Browser&scopes=llm:call,embeddings:create,images:generate,models:read,audio:transcribe,audio:translate,audio:synthesis,audio:diarize';
    const docsUrl = 'https://docs.datalabrotterdam.nl/services/nova-ai';

    function submit(event: SubmitEvent) {
        event.preventDefault();
        if (apiKey.trim() && !busy) {
            onConnect(apiKey.trim());
        }
    }
</script>

<main class="connect-screen">
    <button class="back" type="button" onclick={onBack}><Icon icon="arrow-left" />{t.common.back}</button>

    <div class="connect-brand">
        <span class="nova-mark connect-mark" style:--mark-url={`url("${markUrl}")`} aria-hidden="true"></span>
        <span>Nova AI</span>
    </div>

    <div class="connect-card">
        <h1>{t.onboarding.connect.title}</h1>
        <p class="lead">
            {#each t.onboarding.connect.lead.split(/(\{read\}|\{call\})/) as part, index (index)}
                {#if part === '{read}'}<code>models:read</code>{:else if part === '{call}'}<code>llm:call</code>{:else}{part}{/if}
            {/each}
        </p>

        <div class="nova-sign-in">
            <Button variant="primary" block loading={busy} disabled={busy} onclick={onSignIn}>
                {busy ? t.onboarding.connect.signingIn : t.onboarding.connect.signIn}
            </Button>
            <p>{t.onboarding.connect.signInText}</p>
            {#if signInError}
                <p class="error" role="alert"><Icon icon="x-circle" />{signInError}</p>
            {/if}
        </div>

        <h2 class="or-key">{t.onboarding.connect.orKey}</h2>

        <ol class="connect-steps">
            <li class="step">
                <strong aria-hidden="true">1</strong>
                <div>
                    <h2>{t.onboarding.connect.createTitle}</h2>
                    <p>{t.onboarding.connect.createText}</p>
                    <Button flex href={apiKeyUrl} target="_blank" rel="noreferrer">
                        {t.onboarding.connect.create}<Icon icon="box-arrow-up-right" margin="left" />
                    </Button>
                </div>
            </li>
            <li class="step">
                <strong aria-hidden="true">2</strong>
                <form onsubmit={submit}>
                    <h2><label for="apiKey">{t.onboarding.connect.pasteTitle}</label></h2>
                    <p>{t.onboarding.connect.pasteText}</p>
                    <div class="input" class:invalid={Boolean(error)}>
                        <input
                                id="apiKey"
                                type={reveal ? 'text' : 'password'}
                                bind:value={apiKey}
                                placeholder="sk_live_…"
                                autocomplete="off"
                                spellcheck="false"
                                aria-invalid={Boolean(error)}
                                aria-describedby={error ? 'apiKeyError' : undefined}
                                disabled={busy}
                        />
                        <button class="reveal" type="button" aria-label={reveal ? t.onboarding.connect.hide : t.onboarding.connect.show} aria-pressed={reveal} onclick={() => (reveal = !reveal)}>
                            <Icon icon={reveal ? 'eye-slash' : 'eye'} />
                        </button>
                    </div>
                    {#if error}
                        <p id="apiKeyError" class="error" role="alert"><Icon icon="x-circle" />{error}</p>
                    {/if}
                    <Button type="submit" variant="primary" block loading={busy} disabled={busy || !apiKey.trim()}>
                        {busy ? t.onboarding.connect.connecting : t.onboarding.connect.connect}
                    </Button>
                </form>
            </li>
        </ol>
    </div>

    <a class="docs" href={docsUrl} target="_blank" rel="noreferrer"><Icon icon="book" />{t.onboarding.connect.docs}</a>
</main>

<style lang="scss">
  .nova-sign-in {
    display: grid;
    gap: 0.5rem;
    margin-bottom: 1.25rem;

    p {
      margin: 0;
      color: var(--color-text-muted);
      font-size: 0.85rem;
    }
  }

  .or-key {
    margin: 0 0 0.75rem;
    color: var(--color-text-muted);
    font-size: 0.85rem;
    font-weight: 600;
  }

  /* The brand, card and docs link sit in the middle of the panel; Back stays in its corner. */
  .connect-screen {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 100%;
    padding: 3rem 1rem 1.5rem;
  }

  .back {
    position: absolute;
    top: 0.75rem;
    left: 1rem;
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.3rem 0.6rem;
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    color: var(--color-text-muted);
    font: inherit;
    font-size: 0.85rem;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      background: color-mix(in srgb, var(--color-text-primary) 7%, transparent);
      color: var(--color-text-primary);
    }
  }

  .connect-brand {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin-bottom: 1.25rem;
    font-size: 1.45rem;
    font-weight: 500;
  }

  .connect-mark {
    width: 2.25rem;
    height: 2.25rem;
    color: var(--color-text-primary);
  }

  .connect-card {
    width: min(100%, 26rem);
    padding: 1.4rem;
    border: 1px solid var(--color-border-primary);
    border-radius: 1rem;
    background: var(--color-background-secondary);
  }

  h1 {
    margin: 0 0 0.5rem;
    font-size: 1.25rem;
    font-weight: 500;
  }

  .lead {
    color: var(--color-text-secondary);
    font-size: 0.875rem;
    line-height: 1.55;
  }

  code {
    padding: 0.1rem 0.35rem;
    border-radius: 0.35rem;
    background: var(--color-background-tertiary);
    font-size: 0.8em;
  }

  .connect-steps {
    display: grid;
    gap: 1.5rem;
    margin: 1.25rem 0 0;
    padding: 1.25rem 0 0;
    border-top: 1px solid var(--color-border-primary);
    list-style: none;
  }

  .step {
    display: grid;
    grid-template-columns: 1.75rem 1fr;
    gap: 0.9rem;

    > div,
    > form {
      display: grid;
      gap: 0.6rem;
      min-width: 0;
    }

    > strong {
      display: grid;
      place-items: center;
      width: 1.75rem;
      height: 1.75rem;
      border-radius: 50%;
      background: var(--color-primary-soft);
      color: var(--color-primary);
      font-size: 0.85rem;
    }

    h2 {
      margin: 0.15rem 0 -0.3rem;
      font-size: 0.95rem;
      font-weight: 600;
    }

    p {
      color: var(--color-text-muted);
      font-size: 0.82rem;
      line-height: 1.5;
    }
  }

  /* The key field, as Nova AI Desktop's ApiKeyField. */
  .input {
    display: flex;
    align-items: center;
    border: 1px solid var(--color-border-primary);
    border-radius: 0.6rem;
    background: var(--color-background-primary);

    &:focus-within {
      border-color: var(--color-primary);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 18%, transparent);
    }

    &.invalid {
      border-color: var(--color-danger);
    }
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 0.55rem 0.7rem;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--color-text-primary);
    font: inherit;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.85rem;

    &::placeholder {
      color: var(--color-text-muted);
    }
  }

  .reveal {
    display: grid;
    place-items: center;
    width: 2.2rem;
    align-self: stretch;
    border: 0;
    background: transparent;
    color: var(--color-text-muted);
    cursor: pointer;

    &:hover,
    &:focus-visible {
      color: var(--color-text-primary);
    }
  }

  .step .error {
    display: flex;
    align-items: flex-start;
    gap: 0.4rem;
    color: var(--color-danger);
    overflow-wrap: anywhere;
  }

  .docs {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    margin-top: 1.25rem;
    color: var(--color-text-muted);
    font-size: 0.8rem;

    &:hover {
      color: var(--color-text-primary);
    }
  }
</style>

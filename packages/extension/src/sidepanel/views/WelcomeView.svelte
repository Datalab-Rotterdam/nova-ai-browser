<script lang="ts">
    /** The first screen of the panel, as Nova AI Desktop's connect screen: the brand and one card. */
    import Button from '$lib/client-lib/components/actions/Button.svelte';
    import Icon, { type Icons } from '$lib/client-lib/components/icons/Icon.svelte';
    import { t } from '$lib/i18n/index.svelte';
    import datalabUrl from '../../assets/datalab-logo.svg?url';
    import markUrl from '../../assets/nova-mark.svg?url';

    let { onGetStarted }: { onGetStarted: () => void } = $props();

    const docsUrl = 'https://docs.datalabrotterdam.nl/services/nova-ai';

    const FEATURES: { icon: Icons; key: keyof typeof t.onboarding.welcome.features }[] = [
        { icon: 'cursor', key: 'cursor' },
        { icon: 'collection', key: 'group' },
        { icon: 'shield-check', key: 'asks' },
        { icon: 'plug', key: 'apps' }
    ];
</script>

<main class="connect-screen">
    <div class="connect-brand">
        <span class="nova-mark connect-mark" style:--mark-url={`url("${markUrl}")`} aria-hidden="true"></span>
        <span>Nova AI</span>
    </div>

    <div class="connect-card">
        <h1>{t.onboarding.welcome.title}</h1>
        <p class="lead">{t.onboarding.welcome.lead}</p>

        <ul class="features">
            {#each FEATURES as feature (feature.icon)}
                <li><span class="feature-icon"><Icon icon={feature.icon} /></span><span>{t.onboarding.welcome.features[feature.key]}</span></li>
            {/each}
        </ul>

        <div class="actions">
            <Button variant="primary" block onclick={onGetStarted}>{t.onboarding.welcome.connect}</Button>
            <Button transparent flex href={docsUrl} target="_blank" rel="noreferrer">
                {t.onboarding.welcome.docs}<Icon icon="box-arrow-up-right" margin="left" />
            </Button>
        </div>
    </div>

    <footer>
        <span class="nova-mark datalab" style:--mark-url={`url("${datalabUrl}")`} role="img" aria-label="DataLab Rotterdam"></span>
    </footer>
</main>

<style lang="scss">
  .connect-screen {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-height: 100%;
    padding: 2.5rem 1rem 1rem;
  }

  .connect-brand {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin: auto 0 1.25rem;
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

  .features {
    display: grid;
    gap: 0.85rem;
    margin: 1.25rem 0 0;
    padding: 1.25rem 0 0;
    border-top: 1px solid var(--color-border-primary);
    list-style: none;

    li {
      display: grid;
      grid-template-columns: 1.75rem 1fr;
      gap: 0.75rem;
      align-items: center;
      color: var(--color-text-secondary);
      font-size: 0.85rem;
      line-height: 1.45;
    }
  }

  .feature-icon {
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 50%;
    background: var(--color-primary-soft);
    color: var(--color-primary);
    font-size: 0.85rem;
  }

  .actions {
    display: grid;
    gap: 0.35rem;
    margin-top: 1.5rem;
  }

  footer {
    display: flex;
    justify-content: center;
    margin-top: auto;
    padding-top: 2rem;
    color: var(--color-text-muted);
    opacity: 0.6;
  }

  .datalab {
    width: 6.5rem;
    height: 1.9rem;
  }
</style>

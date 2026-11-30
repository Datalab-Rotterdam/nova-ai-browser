<script lang="ts">
    /**
     * client-lib's Tooltip as the composer uses it: the control's name, then what it does or is set
     * to. With `target` it attaches to an existing element (the layout stays as it is); otherwise it
     * wraps its children. `hidden` keeps it away while the control's own menu is open.
     */
    import type { Snippet } from 'svelte';
    import Tooltip from '$lib/client-lib/components/overlays/Tooltip.svelte';

    interface Props {
        label: string;
        detail?: string;
        target?: HTMLElement;
        hidden?: boolean;
        children?: Snippet;
    }

    let { label, detail, target, hidden = false, children }: Props = $props();
</script>

{#snippet tip()}
    <span class="nova-tip"><strong>{label}</strong>{#if detail}<span>{detail}</span>{/if}</span>
{/snippet}

<Tooltip {target} delay={300} text={hidden ? undefined : tip}>{@render children?.()}</Tooltip>

<script lang="ts">
	/**
	 * A slim floating scroll indicator (from Nova AI Desktop) for `scroller`, in place of its native scrollbar. It shows
	 * while scrolling, near the right edge and while dragged. Needs a `position: relative` parent.
	 */
	let { scroller }: { scroller: HTMLElement | null } = $props();

	let track = $state<HTMLElement | null>(null);
	let size = $state(0);
	let top = $state(0);
	let scrolling = $state(false);
	let near = $state(false);
	let hover = $state(false);
	let dragging = $state(false);
	const visible = $derived(scrolling || near || hover || dragging);

	function measure() {
		if (!scroller || !track) return;
		const { scrollTop, scrollHeight, clientHeight } = scroller;
		const room = track.clientHeight;
		size = scrollHeight > clientHeight + 1 ? Math.max(36, (clientHeight / scrollHeight) * room) : 0;
		top = (scrollTop / (scrollHeight - clientHeight || 1)) * (room - size);
	}

	$effect(() => {
		const element = scroller;
		if (!element) return;
		let frame = 0;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const schedule = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(measure);
		};
		// Content grows while streaming and images load, so watch the scroller and its children.
		const resize = new ResizeObserver(schedule);
		const watch = () => {
			resize.disconnect();
			resize.observe(element);
			for (const child of element.children) resize.observe(child);
			schedule();
		};
		const children = new MutationObserver(watch);
		const onScroll = () => {
			schedule();
			scrolling = true;
			clearTimeout(timer);
			timer = setTimeout(() => (scrolling = false), 1000);
		};
		const onMove = (event: PointerEvent) => {
			near = element.getBoundingClientRect().right - event.clientX < 28;
		};
		const onLeave = () => (near = false);
		children.observe(element, { childList: true });
		element.addEventListener('scroll', onScroll, { passive: true });
		element.addEventListener('pointermove', onMove);
		element.addEventListener('pointerleave', onLeave);
		watch();
		return () => {
			cancelAnimationFrame(frame);
			clearTimeout(timer);
			resize.disconnect();
			children.disconnect();
			element.removeEventListener('scroll', onScroll);
			element.removeEventListener('pointermove', onMove);
			element.removeEventListener('pointerleave', onLeave);
		};
	});

	function drag(event: PointerEvent) {
		const element = scroller;
		const thumb = event.currentTarget as HTMLElement;
		if (!element || !track) return;
		event.preventDefault();
		thumb.setPointerCapture(event.pointerId);
		dragging = true;
		const startY = event.clientY;
		const startScroll = element.scrollTop;
		const ratio = (element.scrollHeight - element.clientHeight) / (track.clientHeight - size);
		const move = (e: PointerEvent) =>
			(element.scrollTop = startScroll + (e.clientY - startY) * ratio);
		const end = () => {
			dragging = false;
			thumb.removeEventListener('pointermove', move);
			thumb.removeEventListener('pointerup', end);
			thumb.removeEventListener('pointercancel', end);
		};
		thumb.addEventListener('pointermove', move);
		thumb.addEventListener('pointerup', end);
		thumb.addEventListener('pointercancel', end);
	}
</script>

<div class="track" bind:this={track} aria-hidden="true">
	{#if size}
		<!-- Mouse only: the keyboard and wheel scroll the conversation itself. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="thumb"
			class:visible
			class:dragging
			style:height="{size}px"
			style:transform="translateY({top}px)"
			onpointerdown={drag}
			onpointerenter={() => (hover = true)}
			onpointerleave={() => (hover = false)}
		></div>
	{/if}
</div>

<style>
	.track {
		position: absolute;
		top: 0.5rem;
		right: 2px;
		bottom: 0.5rem;
		width: 12px;
		pointer-events: none;
	}
	.thumb {
		width: 100%;
		border: 4px solid transparent;
		border-radius: 999px;
		background: color-mix(in srgb, var(--color-text-primary) 30%, transparent);
		background-clip: padding-box;
		opacity: 0;
		pointer-events: auto;
		touch-action: none;
		transition:
			opacity 0.25s ease,
			border-width 0.15s ease,
			background-color 0.15s ease;
	}
	.thumb.visible {
		opacity: 1;
	}
	.thumb:hover,
	.thumb.dragging {
		border-width: 3px;
		background-color: color-mix(in srgb, var(--color-text-primary) 50%, transparent);
	}
</style>

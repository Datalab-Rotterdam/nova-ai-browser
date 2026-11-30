<script lang="ts" module>
    // Nova AI Desktop's EffortGrid (composer/EffortGrid.svelte): the field behind "Extra high".
    const cell = 9;
    const gap = 3;
    const pitch = cell + gap;
    const smooth = (x: number) => {
        const t = Math.max(0, Math.min(1, x));
        return t * t * (3 - 2 * t);
    };

    /** A colour mixed towards white, for the lighter tints of the same hue; `#rrggbb` in, out. */
    const lighten = (hex: string, towardsWhite: number) =>
        '#' +
        [1, 3, 5]
            .map((at) => {
                const channel = parseInt(hex.slice(at, at + 2), 16);
                return Math.round(channel + (255 - channel) * towardsWhite)
                    .toString(16)
                    .padStart(2, '0');
            })
            .join('');

    /**
     * Draws a field of small squares in one colour, the theme's `--color-primary`, in many tints.
     * Each square breathes at its own slow pace, a soft wave drifts across, and the field is
     * revealed from left to right when it appears.
     */
    function squares(canvas: HTMLCanvasElement) {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const theme = getComputedStyle(canvas).getPropertyValue('--color-primary').trim();
        // The canvas reads any colour and reports it back as `#rrggbb`.
        ctx.fillStyle = theme || '#6633ee';
        const colour = /^#[0-9a-f]{6}$/i.test(String(ctx.fillStyle))
            ? String(ctx.fillStyle)
            : '#6633ee';
        const light = lighten(colour, 0.45);
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

        let width = 0;
        let height = 0;
        let cols = 0;
        let rows = 0;
        let dpr = 1;
        /** Where each square is in its breathing, and how fast it breathes (turns per second). */
        let phase = new Float32Array(0);
        let pace = new Float32Array(0);
        let start = performance.now();

        function resize() {
            const box = canvas.getBoundingClientRect();
            width = box.width;
            height = box.height;
            dpr = devicePixelRatio || 1;
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
            cols = Math.max(1, Math.floor((width + gap) / pitch));
            rows = Math.max(1, Math.floor((height + gap) / pitch));
            phase = Float32Array.from({ length: cols * rows }, () => Math.random() * Math.PI * 2);
            pace = Float32Array.from({ length: cols * rows }, () => 0.08 + Math.random() * 0.17);
            draw(performance.now());
        }

        function draw(now: number) {
            if (!ctx) return;
            // A still picture, for those who ask for less motion, is the field a moment in.
            const t = still ? 3 : (now - start) / 1000;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = colour;
            // The field is centred, so both ends have the same margin.
            const left = (width - (cols * pitch - gap)) / 2;
            const top = (height - (rows * pitch - gap)) / 2;
            for (let row = 0; row < rows; row++)
                for (let col = 0; col < cols; col++) {
                    const at = row * cols + col;
                    // Breathing: mostly dim, now and then a soft highlight.
                    const breath = ((1 + Math.sin(Math.PI * 2 * pace[at] * t + phase[at])) / 2) ** 2.5;
                    // A slow diagonal wave, a little brighter than the breathing.
                    const wave = ((1 + Math.sin(col * 0.16 - row * 0.2 - t * 0.9)) / 2) ** 5;
                    const level = Math.max(breath * 0.75, wave);
                    const reveal = smooth((t - col * 0.018) / 0.7);
                    const x = left + col * pitch;
                    const y = top + row * pitch;
                    ctx.globalAlpha = (0.07 + level * 0.42) * reveal;
                    ctx.fillRect(x, y, cell, cell);
                    // The brightest squares are lighter tints of the same colour.
                    if (level > 0.5) {
                        ctx.globalAlpha = (level - 0.5) * 0.9 * reveal;
                        ctx.fillStyle = light;
                        ctx.fillRect(x, y, cell, cell);
                        ctx.fillStyle = colour;
                    }
                }
        }

        let frame = 0;
        function tick(now: number) {
            draw(now);
            frame = requestAnimationFrame(tick);
        }

        const observer = new ResizeObserver(resize);
        observer.observe(canvas);
        start = performance.now();
        resize();
        if (!still) frame = requestAnimationFrame(tick);
        return {
            destroy() {
                cancelAnimationFrame(frame);
                observer.disconnect();
            }
        };
    }
</script>

<script lang="ts">
    import { cubicOut } from 'svelte/easing';
    import { scale } from 'svelte/transition';

    /**
     * A calm field of small squares, behind the content of the parent (the thinking-effort section,
     * at its highest level), which must be positioned,
     * round and its own stacking context. It grows into view when `on` turns true and fades out
     * when it turns false.
     */
    let { on }: { on: boolean } = $props();
</script>

{#if on}
    <span
        class="layer"
        data-effort-grid
        aria-hidden="true"
        transition:scale={{ start: 0.96, duration: 700, easing: cubicOut }}
    >
        <canvas use:squares></canvas>
    </span>
{/if}

<style>
    .layer {
        position: absolute;
        inset: 0;
        z-index: -1;
        overflow: hidden;
        border-radius: inherit;
        pointer-events: none;
        /* Fades out towards all four edges, and is calmer behind the text in the middle. */
        --fade-x: linear-gradient(
            to right,
            transparent,
            #000 2.5rem,
            #000 calc(100% - 2.5rem),
            transparent
        );
        --fade-y: linear-gradient(
            to bottom,
            transparent,
            #000 1.5rem,
            #000 calc(100% - 1.5rem),
            transparent
        );
        --calm: linear-gradient(to bottom, #000, rgba(0, 0, 0, 0.55) 45%, rgba(0, 0, 0, 0.75));
        -webkit-mask-image: var(--fade-x), var(--fade-y), var(--calm);
        -webkit-mask-composite: source-in;
        mask-image: var(--fade-x), var(--fade-y), var(--calm);
        mask-composite: intersect;
    }
    canvas {
        display: block;
        width: 100%;
        height: 100%;
    }
</style>

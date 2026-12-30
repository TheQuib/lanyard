<script lang="ts">
	import { clampCrop, cropRect, MAX_ZOOM, panCrop, type CropState } from '#lib/photos/crop.ts';
	import { sourceSize, type Source } from '#lib/photos/image.ts';

	let { source, crop = $bindable() }: { source: Source; crop: CropState } = $props();

	let canvas: HTMLCanvasElement;
	let frame: HTMLDivElement;
	const size = $derived(sourceSize(source));

	// Redraw the visible crop whenever it or the frame size changes.
	let frameW = $state(0);
	let frameH = $state(0);
	$effect(() => {
		if (!canvas || !frameW) return;
		const dpr = window.devicePixelRatio || 1;
		canvas.width = Math.round(frameW * dpr);
		canvas.height = Math.round(frameH * dpr);
		const ctx = canvas.getContext('2d')!;
		ctx.imageSmoothingQuality = 'high';
		const r = cropRect(crop, size.width, size.height);
		ctx.drawImage(source, r.x, r.y, r.width, r.height, 0, 0, canvas.width, canvas.height);
	});

	const pointers = new Map<number, { x: number; y: number }>();
	let pinch: { dist: number; zoom: number } | null = null;

	const dist = () => {
		const [a, b] = [...pointers.values()];
		return Math.hypot(a.x - b.x, a.y - b.y);
	};

	function down(e: PointerEvent) {
		frame.setPointerCapture(e.pointerId);
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		if (pointers.size === 2) pinch = { dist: dist(), zoom: crop.zoom };
	}

	function move(e: PointerEvent) {
		const prev = pointers.get(e.pointerId);
		if (!prev) return;
		const next = { x: e.clientX, y: e.clientY };
		pointers.set(e.pointerId, next);
		if (pointers.size === 1) {
			crop = panCrop(crop, next.x - prev.x, next.y - prev.y, frameW, size.width, size.height);
		} else if (pinch && pointers.size === 2) {
			crop = clampCrop({ ...crop, zoom: pinch.zoom * (dist() / pinch.dist) }, size.width, size.height);
			crop = panCrop(crop, (next.x - prev.x) / 2, (next.y - prev.y) / 2, frameW, size.width, size.height);
		}
	}

	function up(e: PointerEvent) {
		pointers.delete(e.pointerId);
		if (pointers.size < 2) pinch = null;
	}

	function wheel(e: WheelEvent) {
		e.preventDefault();
		crop = clampCrop({ ...crop, zoom: crop.zoom * Math.exp(-e.deltaY / 400) }, size.width, size.height);
	}

	function key(e: KeyboardEvent) {
		const step = e.shiftKey ? 40 : 10;
		const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
		if (moves[e.key]) {
			e.preventDefault();
			crop = panCrop(crop, ...moves[e.key], frameW, size.width, size.height);
		} else if (e.key === '+' || e.key === '=' || e.key === '-') {
			e.preventDefault();
			crop = clampCrop({ ...crop, zoom: crop.zoom * (e.key === '-' ? 0.9 : 1.1) }, size.width, size.height);
		}
	}
</script>

<div class="cropper">
	<!-- A 2-D pan surface has no matching ARIA widget; it is focusable and handles arrow keys and +/-. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		class="frame"
		bind:this={frame}
		bind:clientWidth={frameW}
		bind:clientHeight={frameH}
		onpointerdown={down}
		onpointermove={move}
		onpointerup={up}
		onpointercancel={up}
		onwheel={wheel}
		onkeydown={key}
		role="application"
		aria-label="Photo crop. Drag to move, pinch or use the slider to zoom. Arrow keys also move."
		tabindex="0"
	>
		<canvas bind:this={canvas}></canvas>
		<span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>
		<span class="hint">Drag to adjust crop</span>
	</div>
	<label class="zoom">
		<span class="sr-only">Zoom</span>
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M8 11h6M20 20l-4-4" /></svg>
		<input
			type="range"
			min="1"
			max={MAX_ZOOM}
			step="0.01"
			value={crop.zoom}
			oninput={(e) => (crop = clampCrop({ ...crop, zoom: Number(e.currentTarget.value) }, size.width, size.height))}
		/>
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M8 11h6M11 8v6M20 20l-4-4" /></svg>
	</label>
</div>

<style>
	.cropper {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 16px;
		height: 100%;
		width: 100%;
	}
	.frame {
		position: relative;
		height: 100%;
		max-height: 100%;
		max-width: 100%;
		aspect-ratio: 4 / 5;
		border-radius: var(--radius-l);
		overflow: hidden;
		touch-action: none;
		cursor: grab;
		background: var(--surface);
		flex: 1 1 auto;
		min-height: 0;
	}
	.frame:active {
		cursor: grabbing;
	}
	canvas {
		width: 100%;
		height: 100%;
		display: block;
	}
	.corner {
		position: absolute;
		width: 22px;
		height: 22px;
		border: 3px solid #fff;
		pointer-events: none;
	}
	.tl {
		top: 10px;
		left: 10px;
		border-right: 0;
		border-bottom: 0;
	}
	.tr {
		top: 10px;
		right: 10px;
		border-left: 0;
		border-bottom: 0;
	}
	.bl {
		bottom: 10px;
		left: 10px;
		border-right: 0;
		border-top: 0;
	}
	.br {
		bottom: 10px;
		right: 10px;
		border-left: 0;
		border-top: 0;
	}
	.hint {
		position: absolute;
		top: 14px;
		left: 50%;
		transform: translateX(-50%);
		padding: 6px 12px;
		border-radius: var(--radius-full);
		background: color-mix(in srgb, var(--bg) 80%, transparent);
		color: var(--text);
		font-size: var(--type-label);
		font-weight: 600;
		pointer-events: none;
		white-space: nowrap;
	}
	.zoom {
		display: flex;
		align-items: center;
		gap: 10px;
		color: var(--muted);
		width: min(320px, 100%);
	}
	.zoom input {
		flex: 1;
		accent-color: var(--brand-line);
	}
</style>

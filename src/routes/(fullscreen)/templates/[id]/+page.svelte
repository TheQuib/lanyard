<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { deserialize } from '$app/forms';
	import { bwipCodes } from '#lib/badge/codes.ts';
	import { fonts } from '#lib/badge/fonts.svelte.ts';
	import { canvasMeasure } from '#lib/badge/measure.ts';
	import { renderSide } from '#lib/badge/render.ts';
	import { cardSize, type BadgeElement, type BadgeTemplate, type Orientation } from '#lib/badge/types.ts';
	import { alignBox, ELEMENT_LABELS, GRID, imageToDataUrl, moveLayer, newElement, PHOTO_RATIO, resizeBox, rotateLayout, round, snap, type Align, type Handle } from '#lib/badge/edit.ts';
	import ElementProps from './ElementProps.svelte';

	let { data } = $props();

	// The template being edited. History holds JSON snapshots for undo.
	let name = $state(untrack(() => data.name));
	let tpl = $state<BadgeTemplate>(untrack(() => structuredClone(data.template)));
	let savedJson = $state(untrack(() => JSON.stringify({ name: data.name, template: data.template })));
	let side = $state<'front' | 'back'>('front');
	let selectedId = $state<string | null>(null);
	let sampleKey = $state(untrack(() => data.samples[0]?.key));
	let snapOn = $state(true);
	let showGrid = $state(false);
	let saving = $state(false);
	let message = $state<{ text: string; error?: boolean } | null>(null);
	let stageW = $state(800);
	let stageH = $state(600);
	let dragging = $state(false);

	let history: string[] = [];
	let cursor = -1;

	const json = $derived(JSON.stringify({ name, template: tpl }));
	const dirty = $derived(json !== savedJson);
	const sideData = $derived(side === 'back' ? tpl.back : tpl.front);
	const elements = $derived(sideData?.elements ?? []);
	const selected = $derived(elements.find((e) => e.id === selectedId) ?? null);
	const card = $derived(cardSize(tpl.orientation));
	const sample = $derived(data.samples.find((s) => s.key === sampleKey)?.data ?? data.samples[0].data);
	/** Screen pixels per inch: fit the card in the stage, at most 3× print size. */
	const scale = $derived(Math.max(60, Math.min((stageW - 80) / card.width, (stageH - 140) / card.height, 288)));
	const svg = $derived(sideData ? renderSide(sideData, tpl.orientation, sample, { measure: fonts.ready ? canvasMeasure : undefined, codes: bwipCodes, placeholders: true, idPrefix: 'd' }) : '');

	// Record history once edits settle; skipped while dragging so a drag is one undo step.
	let timer: ReturnType<typeof setTimeout>;
	$effect(() => {
		const snapshot = JSON.stringify(tpl);
		if (dragging) return;
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (history[cursor] === snapshot) return;
			history = [...history.slice(0, cursor + 1), snapshot].slice(-100);
			cursor = history.length - 1;
		}, 250);
	});

	function restore(i: number) {
		cursor = i;
		tpl = JSON.parse(history[i]);
		if (selectedId && !elements.some((e) => e.id === selectedId)) selectedId = null;
	}
	const undo = () => cursor > 0 && restore(cursor - 1);
	const redo = () => cursor < history.length - 1 && restore(cursor + 1);

	function update(id: string, patch: Partial<BadgeElement>) {
		const s = side === 'back' ? tpl.back : tpl.front;
		if (!s) return;
		const i = s.elements.findIndex((e) => e.id === id);
		if (i >= 0) s.elements[i] = { ...s.elements[i], ...patch } as BadgeElement;
	}

	function setElements(list: BadgeElement[]) {
		const s = side === 'back' ? tpl.back : tpl.front;
		if (s) s.elements = list;
	}

	let imageInput: HTMLInputElement;
	let replaceImageFor: string | null = null;

	async function add(type: BadgeElement['type']) {
		if (type === 'image') {
			replaceImageFor = null;
			imageInput.click();
			return;
		}
		const el = newElement(type, tpl.orientation, elements);
		setElements([...elements, el]);
		selectedId = el.id;
	}

	async function onImage(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		try {
			const src = await imageToDataUrl(file);
			if (replaceImageFor) update(replaceImageFor, { src } as Partial<BadgeElement>);
			else {
				const el = newElement('image', tpl.orientation, elements, src);
				setElements([...elements, el]);
				selectedId = el.id;
			}
		} catch {
			flash("Couldn't open that image. Use a PNG or JPEG.", true);
		}
	}

	function replaceImage(id: string) {
		replaceImageFor = id;
		imageInput.click();
	}

	function remove(id: string) {
		setElements(elements.filter((e) => e.id !== id));
		if (selectedId === id) selectedId = null;
	}

	function duplicate(id: string) {
		const el = elements.find((e) => e.id === id);
		if (!el) return;
		const copy = { ...structuredClone($state.snapshot(el)), id: newElement('rect', tpl.orientation, elements).id, x: round(el.x + 0.0625), y: round(el.y + 0.0625) } as BadgeElement;
		delete copy.name;
		const i = elements.indexOf(el);
		setElements([...elements.slice(0, i + 1), copy, ...elements.slice(i + 1)]);
		selectedId = copy.id;
	}

	function align(how: Align) {
		if (selected) update(selected.id, alignBox(selected, how, tpl.orientation));
	}

	function layer(id: string, dir: 1 | -1) {
		setElements(moveLayer(elements, elements.findIndex((e) => e.id === id), dir));
	}

	function setOrientation(o: Orientation) {
		if (o === tpl.orientation) return;
		tpl.orientation = o;
		tpl.front.elements = rotateLayout(tpl.front.elements, o);
		if (tpl.back) tpl.back.elements = rotateLayout(tpl.back.elements, o);
	}

	function setTwoSided(on: boolean) {
		if (on && !tpl.back) tpl.back = { background: '#ffffff', elements: [] };
		if (!on && tpl.back) {
			if (tpl.back.elements.length && !confirm('Remove the back side and everything on it?')) return;
			tpl.back = null;
			side = 'front';
		}
	}

	// Dragging and resizing. Positions are in inches; the pointer moves in screen pixels.
	let drag: { id: string; handle: Handle | null; px: number; py: number; start: { x: number; y: number; w: number; h: number } } | null = null;

	function startDrag(e: PointerEvent, el: BadgeElement, handle: Handle | null = null) {
		if (e.button !== 0) return;
		e.stopPropagation();
		e.preventDefault();
		selectedId = el.id;
		drag = { id: el.id, handle, px: e.clientX, py: e.clientY, start: { x: el.x, y: el.y, w: el.w, h: el.h } };
		dragging = true;
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
	}

	function onPointerMove(e: PointerEvent) {
		if (!drag) return;
		const el = elements.find((x) => x.id === drag!.id);
		if (!el) return;
		const dx = (e.clientX - drag.px) / scale;
		const dy = (e.clientY - drag.py) / scale;
		const useSnap = snapOn !== e.altKey;
		if (drag.handle) {
			update(el.id, resizeBox(drag.start, drag.handle, dx, dy, { snap: useSnap, keepRatio: el.type === 'photo' && !e.shiftKey ? PHOTO_RATIO : el.type === 'qr' ? 1 : undefined, allowZero: el.type === 'line' }));
		} else {
			update(el.id, { x: snap(drag.start.x + dx, useSnap), y: snap(drag.start.y + dy, useSnap) });
		}
	}

	function endDrag() {
		drag = null;
		dragging = false;
	}

	function onKey(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		const typing = t.closest('input, textarea, select, [contenteditable]');
		const mod = e.metaKey || e.ctrlKey;
		if (mod && e.key.toLowerCase() === 's') {
			e.preventDefault();
			save();
			return;
		}
		if (typing) return;
		if (mod && e.key.toLowerCase() === 'z') {
			e.preventDefault();
			if (e.shiftKey) redo();
			else undo();
		} else if (mod && e.key.toLowerCase() === 'y') {
			e.preventDefault();
			redo();
		} else if (!selected) {
			return;
		} else if (mod && e.key.toLowerCase() === 'd') {
			e.preventDefault();
			duplicate(selected.id);
		} else if (e.key === 'Delete' || e.key === 'Backspace') {
			e.preventDefault();
			remove(selected.id);
		} else if (e.key === 'Escape') {
			selectedId = null;
		} else if (e.key.startsWith('Arrow')) {
			e.preventDefault();
			const step = e.shiftKey ? 0.125 : GRID;
			const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
			const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
			update(selected.id, { x: round(selected.x + dx), y: round(selected.y + dy) });
		}
	}

	function flash(text: string, error = false) {
		message = { text, error };
		if (!error) setTimeout(() => message?.text === text && (message = null), 2500);
	}

	async function save() {
		if (saving) return;
		saving = true;
		const body = new FormData();
		const sent = json;
		body.set('body', sent);
		try {
			const res = await fetch('?/save', { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
			const result = deserialize(await res.text());
			if (result.type === 'success') {
				savedJson = sent;
				flash('Saved');
			} else if (result.type === 'failure') {
				flash(String((result.data as { error?: string })?.error ?? "Couldn't save."), true);
			} else {
				flash("Couldn't save. Check you're still signed in.", true);
			}
		} catch {
			flash("Couldn't save. Check your connection.", true);
		} finally {
			saving = false;
		}
	}

	beforeNavigate((nav) => {
		if (dirty && !confirm('Leave without saving your changes?')) nav.cancel();
	});

	onMount(() => {
		const warn = (e: BeforeUnloadEvent) => {
			if (dirty) e.preventDefault();
		};
		window.addEventListener('beforeunload', warn);
		return () => window.removeEventListener('beforeunload', warn);
	});

	const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
	const TOOLS: { type: BadgeElement['type']; icon: string }[] = [
		{ type: 'text', icon: 'M5 6h14M12 6v13' },
		{ type: 'field', icon: 'M4 7h16M4 12h10M4 17h7' },
		{ type: 'photo', icon: 'M12 11a3 3 0 100-6 3 3 0 000 6zM6 20c0-3.3 2.7-6 6-6s6 2.7 6 6' },
		{ type: 'image', icon: 'M4 5h16v14H4zM4 15l4-4 5 5 3-3 4 4' },
		{ type: 'barcode', icon: 'M4 6v12M7 6v12M10 6v12M14 6v12M16 6v12M20 6v12' },
		{ type: 'qr', icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z' },
		{ type: 'rect', icon: 'M4 6h16v12H4z' },
		{ type: 'line', icon: 'M4 18L20 6' }
	];
	const layerName = (e: BadgeElement) =>
		e.name ?? (e.type === 'text' ? e.text || 'Text' : e.type === 'field' ? `${ELEMENT_LABELS.field}: ${e.field.replace(/^custom:/, '')}` : ELEMENT_LABELS[e.type]);
	const inches = (v: number) => v.toFixed(2);
</script>

<svelte:window onkeydown={onKey} />
<svelte:head><title>{name} · Templates · Lanyard</title></svelte:head>

<input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" bind:this={imageInput} onchange={onImage} tabindex="-1" aria-hidden="true" />

<div class="designer">
	<header>
		<a class="back" href="/templates">
			<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Templates
		</a>
		<div class="title">
			<input class="name" bind:value={name} aria-label="Template name" maxlength="80" />
			<span class="muted">{tpl.orientation === 'portrait' ? 'Portrait' : 'Landscape'} · CR80 · {data.personType === 'student' ? 'Students' : 'Staff'}{data.isDefault ? ' · Default' : ''}</span>
		</div>
		<div class="seg" role="group" aria-label="Side">
			<button class:on={side === 'front'} aria-pressed={side === 'front'} onclick={() => ((side = 'front'), (selectedId = null))}>Front</button>
			<button class:on={side === 'back'} aria-pressed={side === 'back'} disabled={!tpl.back} onclick={() => ((side = 'back'), (selectedId = null))}>Back</button>
		</div>
		<div class="spacer"></div>
		<label class="inline">Preview with
			<select bind:value={sampleKey}>
				{#each data.samples as s (s.key)}<option value={s.key}>{s.label}</option>{/each}
			</select>
		</label>
		<a class="btn" class:disabled={dirty} href={dirty ? undefined : `/print/badges?template=${data.id}${sampleKey !== 'sample' ? `&ids=${sampleKey}` : ''}`} target="_blank" rel="noopener" title={dirty ? 'Save first' : 'Print this template for the preview person'}>Print test</a>
		<button class="btn primary" onclick={save} disabled={saving || !dirty}>{saving ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button>
	</header>

	<div class="body">
		<aside class="left">
			<section>
				<h2>Add</h2>
				<div class="tools">
					{#each TOOLS as t (t.type)}
						<button onclick={() => add(t.type)}>
							<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={t.icon} /></svg>{ELEMENT_LABELS[t.type]}
						</button>
					{/each}
				</div>
			</section>
			<section class="layers">
				<h2>Layers</h2>
				{#if elements.length === 0}<p class="muted small">Nothing on this side yet.</p>{/if}
				<ul>
					{#each [...elements].reverse() as el (el.id)}
						<li>
							<button class="layer" class:on={el.id === selectedId} onclick={() => (selectedId = el.id)}>
								<span class="lname">{layerName(el)}</span><span class="kind">{ELEMENT_LABELS[el.type]}</span>
							</button>
						</li>
					{/each}
				</ul>
				<p class="muted small">Top of the list is drawn on top.</p>
			</section>
		</aside>

		<!-- Clicking empty canvas deselects; keyboard users press Escape instead. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<section class="stage" bind:clientWidth={stageW} bind:clientHeight={stageH} onpointerdown={() => (selectedId = null)}>
			<div class="toolbar" role="toolbar" aria-label="Canvas">
				<label class="inline"><input type="checkbox" bind:checked={snapOn} /> Snap to grid</label>
				<label class="inline"><input type="checkbox" bind:checked={showGrid} /> Show grid</label>
				<button class="icon" onclick={undo} title="Undo (⌘Z)" aria-label="Undo">↶</button>
				<button class="icon" onclick={redo} title="Redo (⇧⌘Z)" aria-label="Redo">↷</button>
			</div>
			{#if sideData}
				<div class="card" style:width="{card.width * scale}px" style:height="{card.height * scale}px">
					<div class="render">{@html svg}</div>
					{#if showGrid}<div class="grid" style:background-size="{scale / 8}px {scale / 8}px"></div>{/if}
					{#each elements as el (el.id)}
						{@const sel = el.id === selectedId}
						<div
							class="box"
							class:sel
							class:line={el.type === 'line'}
							style:left="{el.x * scale}px"
							style:top="{el.y * scale}px"
							style:width="{Math.max(el.w * scale, 6)}px"
							style:height="{Math.max(el.h * scale, 6)}px"
							role="button"
							tabindex="-1"
							aria-label={layerName(el)}
							onpointerdown={(e) => startDrag(e, el)}
							onpointermove={onPointerMove}
							onpointerup={endDrag}
							onpointercancel={endDrag}
						>
							{#if sel}
								{#each HANDLES as h (h)}
									<span class="handle {h}" role="presentation" onpointerdown={(e) => startDrag(e, el, h)} onpointermove={onPointerMove} onpointerup={endDrag} onpointercancel={endDrag}></span>
								{/each}
								<span class="size">{inches(el.w)} × {inches(el.h)} in</span>
							{/if}
						</div>
					{/each}
				</div>
				<p class="caption muted">{card.width} × {card.height} in · Drag to move, Alt turns snapping off{#if selected?.type === 'photo'}, Shift frees the photo shape{/if}</p>
			{/if}
			{#if message}<p class="message" class:error={message.error} role={message.error ? 'alert' : 'status'}>{message.text}</p>{/if}
		</section>

		<aside class="right">
			{#if selected}
				<ElementProps
					el={selected}
					customFields={data.customFields}
					onchange={(patch) => update(selected.id, patch)}
					onalign={align}
					onlayer={(dir) => layer(selected.id, dir)}
					onduplicate={() => duplicate(selected.id)}
					ondelete={() => remove(selected.id)}
					onreplaceimage={() => replaceImage(selected.id)}
				/>
			{:else}
				<div>
					<span class="eyebrow">Template</span>
					<h2 class="ptitle">Badge settings</h2>
				</div>
				<fieldset>
					<legend>Orientation</legend>
					<div class="seg wide">
						<button class:on={tpl.orientation === 'portrait'} onclick={() => setOrientation('portrait')}>Portrait</button>
						<button class:on={tpl.orientation === 'landscape'} onclick={() => setOrientation('landscape')}>Landscape</button>
					</div>
				</fieldset>
				<label class="check"><input type="checkbox" checked={!!tpl.back} onchange={(e) => setTwoSided(e.currentTarget.checked)} /> Two-sided</label>
				{#if sideData}
					<label class="field">{side === 'back' ? 'Back' : 'Front'} background
						<span class="color"><input type="color" bind:value={sideData.background} /><code>{sideData.background}</code></span>
					</label>
				{/if}
				<p class="muted small">Click an element on the badge to change it. Arrow keys nudge, Shift+arrow moves further. ⌘D duplicates, Delete removes, ⌘S saves.</p>
			{/if}
		</aside>
	</div>
</div>

<style>
	.designer {
		height: 100dvh;
		display: flex;
		flex-direction: column;
		background: var(--ground);
	}
	header {
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 10px 16px;
		background: #fff;
		box-shadow: 0 1px 0 var(--border);
		flex-wrap: wrap;
	}
	.back {
		display: flex;
		align-items: center;
		gap: 4px;
		font-weight: 600;
		text-decoration: none;
	}
	.title {
		display: flex;
		flex-direction: column;
	}
	.name {
		font-size: 16px;
		font-weight: 800;
		border: 1px solid transparent;
		border-radius: 6px;
		padding: 2px 6px;
		margin-left: -7px;
		min-width: 220px;
		background: none;
	}
	.name:hover,
	.name:focus {
		border-color: var(--border);
	}
	.spacer {
		flex: 1;
	}
	.muted {
		color: var(--muted);
		font-size: 12px;
	}
	.small {
		font-size: 12px;
		margin: 0;
	}
	.inline {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 13px;
	}
	.inline select {
		padding: 6px 8px;
		border: 1px solid var(--border);
		border-radius: 8px;
	}
	input[type='checkbox'] {
		accent-color: var(--accent);
	}
	.seg {
		display: flex;
		background: var(--ground);
		border-radius: 8px;
		padding: 3px;
	}
	.seg button {
		border: 0;
		background: none;
		padding: 5px 14px;
		border-radius: 6px;
		font-weight: 600;
		font-size: 13px;
		color: var(--muted);
		cursor: pointer;
	}
	.seg button.on {
		background: #fff;
		color: var(--ink);
		box-shadow: 0 1px 2px rgb(0 0 0 / 0.1);
	}
	.seg button:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.seg.wide button {
		flex: 1;
	}
	.btn.disabled {
		opacity: 0.5;
		pointer-events: none;
	}
	.body {
		flex: 1;
		display: flex;
		min-height: 0;
	}
	aside {
		width: 248px;
		flex-shrink: 0;
		background: #fff;
		overflow-y: auto;
		padding: 16px;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: 18px;
	}
	.left {
		box-shadow: 1px 0 0 var(--border);
	}
	.right {
		width: 280px;
		box-shadow: -1px 0 0 var(--border);
	}
	h2 {
		font-size: 11px;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--muted);
		margin: 0 0 8px;
	}
	.tools {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 6px;
	}
	.tools button {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 8px;
		border: 1px solid var(--border);
		background: #fff;
		border-radius: 8px;
		font-size: 12px;
		font-weight: 600;
		cursor: pointer;
		color: var(--ink-2);
	}
	.tools button:hover {
		border-color: var(--accent);
	}
	.layers ul {
		list-style: none;
		margin: 0 0 6px;
		padding: 0;
	}
	.layer {
		width: 100%;
		display: flex;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 8px;
		border: 0;
		background: none;
		border-radius: 6px;
		cursor: pointer;
		font-size: 13px;
		text-align: left;
	}
	.layer:hover {
		background: var(--ground);
	}
	.layer.on {
		background: #fbeedd;
		font-weight: 600;
	}
	.lname {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.kind {
		color: var(--muted);
		font-size: 11px;
		flex-shrink: 0;
	}
	.stage {
		flex: 1;
		min-width: 0;
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		overflow: auto;
	}
	.toolbar {
		align-self: stretch;
		padding: 10px 12px;
		margin-bottom: auto;
		display: flex;
		gap: 14px;
		align-items: center;
	}
	.icon {
		border: 1px solid var(--border);
		background: #fff;
		border-radius: 6px;
		width: 30px;
		height: 28px;
		cursor: pointer;
		font-size: 15px;
	}
	.card {
		position: relative;
		background: #fff;
		border-radius: 10px;
		box-shadow: 0 0 0 1px var(--border), 0 8px 24px rgb(0 0 0 / 0.1);
		touch-action: none;
		user-select: none;
	}
	.render {
		position: absolute;
		inset: 0;
		border-radius: 10px;
		overflow: hidden;
		line-height: 0;
		pointer-events: none;
	}
	.render :global(svg) {
		width: 100%;
		height: 100%;
	}
	.grid {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background-image: linear-gradient(rgb(0 0 0 / 0.07) 1px, transparent 1px), linear-gradient(90deg, rgb(0 0 0 / 0.07) 1px, transparent 1px);
	}
	.box {
		position: absolute;
		box-sizing: border-box;
		cursor: move;
	}
	.box.line {
		margin: -3px 0 0 -3px;
	}
	.box:hover {
		outline: 1px dashed rgb(211 130 41 / 0.7);
	}
	.box.sel {
		outline: 1.5px solid var(--accent);
		z-index: 2;
	}
	.handle {
		position: absolute;
		width: 9px;
		height: 9px;
		background: #fff;
		border: 1.5px solid var(--accent);
		border-radius: 2px;
		box-sizing: border-box;
	}
	.nw { left: -5px; top: -5px; cursor: nwse-resize; }
	.n { left: calc(50% - 4.5px); top: -5px; cursor: ns-resize; }
	.ne { right: -5px; top: -5px; cursor: nesw-resize; }
	.e { right: -5px; top: calc(50% - 4.5px); cursor: ew-resize; }
	.se { right: -5px; bottom: -5px; cursor: nwse-resize; }
	.s { left: calc(50% - 4.5px); bottom: -5px; cursor: ns-resize; }
	.sw { left: -5px; bottom: -5px; cursor: nesw-resize; }
	.w { left: -5px; top: calc(50% - 4.5px); cursor: ew-resize; }
	.size {
		position: absolute;
		top: calc(100% + 8px);
		left: 50%;
		transform: translateX(-50%);
		background: var(--ink);
		color: #fff;
		font-size: 11px;
		padding: 2px 6px;
		border-radius: 4px;
		white-space: nowrap;
		pointer-events: none;
	}
	.caption {
		margin: 14px 0 auto;
	}
	.message {
		position: absolute;
		bottom: 16px;
		background: var(--ink);
		color: #fff;
		padding: 8px 14px;
		border-radius: 8px;
		font-weight: 600;
		margin: 0;
	}
	.message.error {
		background: #9b1c1c;
	}
	.eyebrow {
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.08em;
		color: var(--accent-ink);
		text-transform: uppercase;
	}
	.ptitle {
		font-size: 17px;
		text-transform: none;
		letter-spacing: 0;
		color: var(--ink);
		margin: 2px 0 0;
	}
	fieldset {
		border: 0;
		padding: 0;
		margin: 0;
	}
	legend,
	.field {
		font-size: 12px;
		font-weight: 600;
		color: var(--ink-2);
		margin-bottom: 6px;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
	}
	.color {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.color input {
		width: 36px;
		height: 28px;
		padding: 0;
		border: 1px solid var(--border);
		border-radius: 6px;
		background: none;
	}
</style>

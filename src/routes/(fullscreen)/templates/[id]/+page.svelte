<script lang="ts">
	import { segmented } from '#lib/actions/segmented.ts';
	import { notify, notifyError } from '#lib/notify.ts';
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import { deserialize, enhance } from '$app/forms';
	import { toBadgeData, type PreviewPerson } from '#lib/badge/data.ts';
	import { bwipCodes } from '#lib/badge/codes.ts';
	import { fonts } from '#lib/badge/fonts.svelte.ts';
	import { canvasMeasure } from '#lib/badge/measure.ts';
	import { renderSide } from '#lib/badge/render.ts';
	import { cardSize, type BadgeElement, type BadgeTemplate, type Orientation } from '#lib/badge/types.ts';
	import { alignBox, alignGroup, ELEMENT_LABELS, GRID, imageToDataUrl, intersects, moveLayer, moveTo, newElement, PHOTO_RATIO, resizeBox, rotateLayout, round, snap, type Align, type Handle } from '#lib/badge/edit.ts';
	import ElementProps from './ElementProps.svelte';

	let { data } = $props();

	// The template being edited. History holds JSON snapshots for undo.
	let name = $state(untrack(() => data.name));
	let tpl = $state<BadgeTemplate>(untrack(() => structuredClone(data.template)));
	let personType = $state<'student' | 'staff'>(untrack(() => data.personType));
	let preview = $state<PreviewPerson | null>(untrack(() => data.sample));
	let savedJson = $state(untrack(() => JSON.stringify({ name: data.name, template: data.template, personType: data.personType, sample: data.sample })));
	let side = $state<'front' | 'back'>('front');
	/** Selected element ids on the current side. One id → the properties panel; several → group tools. */
	let picked = $state<string[]>([]);
	// Preview with: the template's own preview data first when it has some.
	let sampleKey = $state(untrack(() => (data.sample ? 'custom' : data.samples[data.personType][0]?.key)));
	let snapOn = $state(true);
	let showGrid = $state(false);
	let saving = $state(false);
	let stageW = $state(800);
	let stageH = $state(600);
	let dragging = $state(false);

	let history: string[] = [];
	let cursor = -1;

	const json = $derived(JSON.stringify({ name, template: tpl, personType, sample: preview }));
	const dirty = $derived(json !== savedJson);
	const sideData = $derived(side === 'back' ? tpl.back : tpl.front);
	const elements = $derived(sideData?.elements ?? []);
	const selectedId = $derived(picked.length === 1 ? picked[0] : null);
	const selected = $derived(elements.find((e) => e.id === selectedId) ?? null);
	const group = $derived(picked.length > 1 ? elements.filter((e) => picked.includes(e.id)) : []);
	const card = $derived(cardSize(tpl.orientation));
	const samples = $derived(data.samples[personType]);
	const blankPreview = (): PreviewPerson => ({ externalId: '', firstName: '', lastName: '', building: null, grade: null, title: null, customFields: {} });
	const sample = $derived(
		sampleKey === 'custom' && preview
			? toBadgeData({ ...preview, ...previewBuilding(preview.building), type: personType, photoId: null }, data.organization)
			: (samples.find((s) => s.key === sampleKey)?.data ?? samples[0].data)
	);
	function previewBuilding(name: string | null) {
		const b = name ? data.buildings.find((x) => x.name === name) : undefined;
		return { buildingShort: b?.shortName ?? null, buildingAbbr: b?.abbreviation ?? null };
	}
	/** Editing preview data switches the preview to it. */
	function setPreview(patch: Partial<PreviewPerson>) {
		preview = { ...(preview ?? blankPreview()), ...patch };
		sampleKey = 'custom';
	}
	function clearPreview() {
		preview = null;
		sampleKey = samples[0]?.key;
	}
	function setPersonType(t: 'student' | 'staff') {
		personType = t;
		if (sampleKey !== 'custom') sampleKey = data.samples[t][0]?.key;
	}
	/** Screen pixels per inch: fit the card in the stage, at most 3× print size. */
	const scale = $derived(Math.max(60, Math.min((stageW - 80) / card.width, (stageH - 140) / card.height, 288)));
	const svg = $derived(sideData ? renderSide(sideData, tpl.orientation, sample, { measure: fonts.ready ? canvasMeasure : undefined, codes: bwipCodes, placeholders: true, idPrefix: 'd' }) : '');

	// Record history once edits settle; skipped while dragging so a drag is one undo step.
	let timer: ReturnType<typeof setTimeout>;
	let pending: string | null = null;
	function record() {
		clearTimeout(timer);
		if (pending === null || history[cursor] === pending) return void (pending = null);
		history = [...history.slice(0, cursor + 1), pending].slice(-100);
		cursor = history.length - 1;
		pending = null;
	}
	$effect(() => {
		const snapshot = JSON.stringify(tpl);
		if (dragging) return;
		pending = snapshot;
		clearTimeout(timer);
		timer = setTimeout(record, 250);
	});

	function restore(i: number) {
		cursor = i;
		tpl = JSON.parse(history[i]);
		picked = picked.filter((id) => elements.some((e) => e.id === id));
	}
	// An edit still settling is recorded first, so a quick ⌘Z undoes it.
	const undo = () => (record(), cursor > 0 && restore(cursor - 1));
	const redo = () => (record(), cursor < history.length - 1 && restore(cursor + 1));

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
		picked = [el.id];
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
				picked = [el.id];
			}
		} catch {
			flash("Couldn't open that image. Use a PNG or JPEG.", true);
		}
	}

	function replaceImage(id: string) {
		replaceImageFor = id;
		imageInput.click();
	}

	function remove(ids: string[]) {
		setElements(elements.filter((e) => !ids.includes(e.id)));
		picked = picked.filter((id) => !ids.includes(id));
	}

	function duplicate(id: string) {
		const el = elements.find((e) => e.id === id);
		if (!el) return;
		const copy = { ...structuredClone($state.snapshot(el)), id: newElement('rect', tpl.orientation, elements).id, x: round(el.x + 0.0625), y: round(el.y + 0.0625) } as BadgeElement;
		delete copy.name;
		const i = elements.indexOf(el);
		setElements([...elements.slice(0, i + 1), copy, ...elements.slice(i + 1)]);
		picked = [copy.id];
	}

	function align(how: Align) {
		if (selected) update(selected.id, alignBox(selected, how, tpl.orientation));
	}
	function alignPicked(how: Align) {
		alignGroup(group, how).forEach((patch, i) => update(group[i].id, patch));
	}

	/** Click picks one; Shift, ⌘ or Ctrl adds or removes it from the selection. */
	function pick(id: string, e?: MouseEvent | PointerEvent) {
		if (e && (e.shiftKey || e.metaKey || e.ctrlKey)) picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
		else if (!picked.includes(id) || !e) picked = [id];
	}

	// Layers: drag a row to reorder. Works with mouse and touch. The list shows the top layer first.
	let layerDrag = $state<{ id: string; over: number | null; pointer: number } | null>(null);
	let layerList = $state<HTMLUListElement>();
	function startLayerDrag(e: PointerEvent, id: string) {
		if (e.button !== 0) return;
		e.preventDefault();
		layerDrag = { id, over: null, pointer: e.pointerId };
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
	}
	function onLayerMove(e: PointerEvent) {
		if (!layerDrag || !layerList) return;
		const rows = [...layerList.querySelectorAll('li')];
		// Gap index in the shown list (0 = above the first row).
		let gap = rows.length;
		for (const [i, row] of rows.entries()) {
			const r = row.getBoundingClientRect();
			if (e.clientY < r.top + r.height / 2) {
				gap = i;
				break;
			}
		}
		layerDrag.over = gap;
	}
	function endLayerDrag() {
		if (layerDrag && layerDrag.over !== null) {
			const n = elements.length;
			const from = elements.findIndex((x) => x.id === layerDrag!.id);
			const shownFrom = n - 1 - from;
			// Gap in the shown (reversed) list → index in the elements array after removing the dragged one.
			let shownTo = layerDrag.over > shownFrom ? layerDrag.over - 1 : layerDrag.over;
			const to = n - 1 - shownTo;
			if (to !== from) setElements(moveTo(elements, from, to));
		}
		layerDrag = null;
	}

	// Drag on empty canvas to select everything the box touches.
	let cardEl = $state<HTMLDivElement>();
	let marquee = $state<{ x0: number; y0: number; x1: number; y1: number; add: string[] } | null>(null);
	function startMarquee(e: PointerEvent) {
		if (e.button !== 0 || !cardEl || (e.target as Element).closest('.toolbar, .caption')) return;
		const r = cardEl.getBoundingClientRect();
		const x = (e.clientX - r.left) / scale;
		const y = (e.clientY - r.top) / scale;
		marquee = { x0: x, y0: y, x1: x, y1: y, add: e.shiftKey || e.metaKey || e.ctrlKey ? [...picked] : [] };
		if (!marquee.add.length) picked = [];
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
	}
	const marqueeBox = $derived(marquee && { x: Math.min(marquee.x0, marquee.x1), y: Math.min(marquee.y0, marquee.y1), w: Math.abs(marquee.x1 - marquee.x0), h: Math.abs(marquee.y1 - marquee.y0) });
	function onMarqueeMove(e: PointerEvent) {
		if (!marquee || !cardEl) return;
		const r = cardEl.getBoundingClientRect();
		marquee.x1 = (e.clientX - r.left) / scale;
		marquee.y1 = (e.clientY - r.top) / scale;
		const hit = elements.filter((el) => intersects(marqueeBox!, el)).map((el) => el.id);
		picked = [...new Set([...marquee.add, ...hit])];
	}
	const endMarquee = () => (marquee = null);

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
	let drag: { id: string; handle: Handle | null; px: number; py: number; start: { x: number; y: number; w: number; h: number }; others: { id: string; x: number; y: number }[] } | null = null;

	function startDrag(e: PointerEvent, el: BadgeElement, handle: Handle | null = null) {
		if (e.button !== 0) return;
		e.stopPropagation();
		e.preventDefault();
		if (handle) picked = [el.id];
		else pick(el.id, e);
		if (!picked.includes(el.id)) return;
		const others = handle ? [] : elements.filter((x) => x.id !== el.id && picked.includes(x.id)).map((x) => ({ id: x.id, x: x.x, y: x.y }));
		drag = { id: el.id, handle, px: e.clientX, py: e.clientY, start: { x: el.x, y: el.y, w: el.w, h: el.h }, others };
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
			const x = snap(drag.start.x + dx, useSnap);
			const y = snap(drag.start.y + dy, useSnap);
			update(el.id, { x, y });
			// Everything else selected moves by the same (snapped) amount.
			for (const o of drag.others) update(o.id, { x: round(o.x + x - drag.start.x), y: round(o.y + y - drag.start.y) });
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
		} else if (mod && e.key.toLowerCase() === 'a') {
			e.preventDefault();
			picked = elements.map((x) => x.id);
		} else if (!picked.length) {
			return;
		} else if (mod && e.key.toLowerCase() === 'd' && selected) {
			e.preventDefault();
			duplicate(selected.id);
		} else if (e.key === 'Delete' || e.key === 'Backspace') {
			e.preventDefault();
			remove(picked);
		} else if (e.key === 'Escape') {
			picked = [];
		} else if (e.key.startsWith('Arrow')) {
			e.preventDefault();
			const step = e.shiftKey ? 0.125 : GRID;
			const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
			const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
			for (const el of elements.filter((x) => picked.includes(x.id))) update(el.id, { x: round(el.x + dx), y: round(el.y + dy) });
		}
	}

	const flash = (text: string, error = false) => (error ? notifyError(text) : notify(text));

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
				await invalidateAll();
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
		e.name ?? (e.type === 'text' ? e.text || 'Text' : e.type === 'field' ? (e.format ? e.format : `${ELEMENT_LABELS.field}: ${e.field.replace(/^custom:/, '')}`) : ELEMENT_LABELS[e.type]);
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
			<span class="muted">{tpl.orientation === 'portrait' ? 'Portrait' : 'Landscape'} · CR80 · {personType === 'student' ? 'Students' : 'Staff'}{data.isDefault ? ' · Default' : ''}</span>
		</div>
		<div class="seg" use:segmented role="group" aria-label="Side">
			<button class:on={side === 'front'} aria-pressed={side === 'front'} onclick={() => ((side = 'front'), (picked = []))}>Front</button>
			<button class:on={side === 'back'} aria-pressed={side === 'back'} disabled={!tpl.back} onclick={() => ((side = 'back'), (picked = []))}>Back</button>
		</div>
		<div class="spacer"></div>
		<label class="inline">Preview with
			<select bind:value={sampleKey} onchange={() => sampleKey === 'custom' && !preview && setPreview({})}>
				{#if preview || sampleKey === 'custom'}<option value="custom">Preview data{preview?.firstName ? ` (${preview.firstName} ${preview.lastName})` : ''}</option>{/if}
				{#each samples as s (s.key)}<option value={s.key}>{s.label}</option>{/each}
				{#if !preview}<option value="custom">Make up preview data…</option>{/if}
			</select>
		</label>
		<a class="btn" class:disabled={dirty} href={dirty ? undefined : `/print/badges?template=${data.id}${sampleKey !== 'sample' && sampleKey !== 'custom' ? `&ids=${sampleKey}` : ''}`} target="_blank" rel="noopener" title={dirty ? 'Save first' : 'Print this template for the preview person'}>Print test</a>
		<button class="btn primary" onclick={save} disabled={saving || !dirty}>{saving ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button>
	</header>

	<div class="body">
		<p class="small-screen">Designing works best on a computer or tablet.</p>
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
				<ul bind:this={layerList} class:sorting={layerDrag}>
					{#each [...elements].reverse() as el, i (el.id)}
						<li class:gap-above={layerDrag?.over === i} class:gap-below={layerDrag?.over === elements.length && i === elements.length - 1} class:moving={layerDrag?.id === el.id}>
							<span
								class="grip"
								role="button"
								tabindex="-1"
								aria-label="Drag to reorder {layerName(el)}"
								onpointerdown={(e) => startLayerDrag(e, el.id)}
								onpointermove={onLayerMove}
								onpointerup={endLayerDrag}
								onpointercancel={() => (layerDrag = null)}
							>⋮⋮</span>
							<button class="layer" class:on={picked.includes(el.id)} onclick={(e) => pick(el.id, e)}>
								<span class="lname">{layerName(el)}</span><span class="kind">{ELEMENT_LABELS[el.type]}</span>
							</button>
						</li>
					{/each}
				</ul>
				<p class="muted small">Top of the list is drawn on top. Drag ⋮⋮ to reorder. Shift-click to pick several.</p>
			</section>
		</aside>

		<!-- Clicking empty canvas deselects; keyboard users press Escape instead. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<section class="stage" bind:clientWidth={stageW} bind:clientHeight={stageH} onpointerdown={startMarquee} onpointermove={onMarqueeMove} onpointerup={endMarquee} onpointercancel={endMarquee}>
			<div class="toolbar" role="toolbar" aria-label="Canvas">
				<label class="inline"><input type="checkbox" bind:checked={snapOn} /> Snap to grid</label>
				<label class="inline"><input type="checkbox" bind:checked={showGrid} /> Show grid</label>
				<button class="icon" onclick={undo} title="Undo (⌘Z)" aria-label="Undo">↶</button>
				<button class="icon" onclick={redo} title="Redo (⇧⌘Z)" aria-label="Redo">↷</button>
			</div>
			{#if sideData}
				<div class="card" bind:this={cardEl} style:width="{card.width * scale}px" style:height="{card.height * scale}px">
					<div class="render">{@html svg}</div>
					{#if showGrid}<div class="grid" style:background-size="{scale / 8}px {scale / 8}px"></div>{/if}
					{#each elements as el (el.id)}
						{@const sel = el.id === selectedId}
						{@const inGroup = picked.length > 1 && picked.includes(el.id)}
						<div
							class="box"
							class:sel
							class:ingroup={inGroup}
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
					{#if marqueeBox && (marqueeBox.w > 0.02 || marqueeBox.h > 0.02)}
						<div class="marquee" style:left="{marqueeBox.x * scale}px" style:top="{marqueeBox.y * scale}px" style:width="{marqueeBox.w * scale}px" style:height="{marqueeBox.h * scale}px"></div>
					{/if}
				</div>
				<p class="caption muted">{card.width} × {card.height} in · Drag to move, drag empty space to select several, Alt turns snapping off{#if selected?.type === 'photo'}, Shift frees the photo shape{/if}</p>
			{/if}
		</section>

		<aside class="right">
			{#if group.length}
				<div>
					<span class="eyebrow">Selection</span>
					<h2 class="ptitle">{group.length} items</h2>
				</div>
				<div class="f">
					Line up with each other
					<div class="seg wide aligns" use:segmented>
						<button onclick={() => alignPicked('left')} title="Left edges">⇤</button>
						<button onclick={() => alignPicked('hcenter')} title="Centers across">↔</button>
						<button onclick={() => alignPicked('right')} title="Right edges">⇥</button>
						<button onclick={() => alignPicked('top')} title="Top edges">⤒</button>
						<button onclick={() => alignPicked('vcenter')} title="Centers down">↕</button>
						<button onclick={() => alignPicked('bottom')} title="Bottom edges">⤓</button>
					</div>
				</div>
				<p class="muted small">Drag any of them to move them together. Arrow keys nudge. Shift-click adds or removes an item.</p>
				<div class="grouprow">
					<button class="btn" onclick={() => (picked = [])}>Deselect</button>
					<button class="btn danger" onclick={() => remove(picked)}>Delete {group.length}</button>
				</div>
			{:else if selected}
				<ElementProps
					el={selected}
					customFields={data.customFields}
					sample={sample}
					onchange={(patch) => update(selected.id, patch)}
					onalign={align}
					onlayer={(dir) => layer(selected.id, dir)}
					onduplicate={() => duplicate(selected.id)}
					ondelete={() => remove([selected.id])}
					onreplaceimage={() => replaceImage(selected.id)}
				/>
			{:else}
				<div>
					<span class="eyebrow">Template</span>
					<h2 class="ptitle">Badge settings</h2>
				</div>
				<fieldset>
					<legend>For</legend>
					<div class="seg wide" use:segmented>
						<button class:on={personType === 'student'} aria-pressed={personType === 'student'} disabled={data.isDefault && data.personType !== 'student'} onclick={() => setPersonType('student')}>Students</button>
						<button class:on={personType === 'staff'} aria-pressed={personType === 'staff'} disabled={data.isDefault && data.personType !== 'staff'} onclick={() => setPersonType('staff')}>Staff</button>
					</div>
					{#if data.isDefault}
						<p class="muted small">Default for {data.personType === 'student' ? 'students' : 'staff'}: every {data.personType === 'student' ? 'student' : 'staff'} badge prints with it. To switch who it's for, make another template their default first.</p>
					{:else}
						<form class="makedefault" method="POST" action="?/makeDefault" use:enhance={() => async ({ result }) => { if (result.type === 'success') { flash(`Now the default for ${personType === 'student' ? 'students' : 'staff'}`); await invalidateAll(); } }}>
							<button class="btn small" disabled={dirty} title={dirty ? 'Save first' : undefined}>Make default for {personType === 'student' ? 'students' : 'staff'}</button>
						</form>
					{/if}
				</fieldset>
				<fieldset>
					<legend>Orientation</legend>
					<div class="seg wide" use:segmented>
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
				<fieldset class="preview-data">
					<legend>Preview data</legend>
					<p class="muted small">A made-up person to design with, saved with this template. It's never printed except by Print test.</p>
					<div class="pgrid">
						<label>First name<input value={preview?.firstName ?? ''} oninput={(e) => setPreview({ firstName: e.currentTarget.value })} /></label>
						<label>Last name<input value={preview?.lastName ?? ''} oninput={(e) => setPreview({ lastName: e.currentTarget.value })} /></label>
						<label>ID<input value={preview?.externalId ?? ''} oninput={(e) => setPreview({ externalId: e.currentTarget.value })} /></label>
						{#if personType === 'student'}
							<label>Grade<input value={preview?.grade ?? ''} oninput={(e) => setPreview({ grade: e.currentTarget.value || null })} /></label>
						{/if}
						<label>Title / dept.<input value={preview?.title ?? ''} oninput={(e) => setPreview({ title: e.currentTarget.value || null })} /></label>
						<label class="span">Building
							<select value={preview?.building ?? ''} onchange={(e) => setPreview({ building: e.currentTarget.value || null })}>
								<option value="">None</option>
								{#each data.buildings as b (b.name)}<option value={b.name}>{b.name}</option>{/each}
							</select>
						</label>
						{#each data.customFields as f (f)}
							<label>{f}<input value={preview?.customFields[f] ?? ''} oninput={(e) => setPreview({ customFields: { ...(preview?.customFields ?? {}), [f]: e.currentTarget.value } })} /></label>
						{/each}
					</div>
					{#if preview}<button class="btn small" onclick={clearPreview}>Clear preview data</button>{/if}
				</fieldset>
				<div class="tplactions">
					<form method="POST" action="?/duplicate"><button class="btn small" disabled={dirty} title={dirty ? 'Save first' : undefined}>Duplicate</button></form>
					{#if !data.isDefault}
						<form method="POST" action="?/delete" use:enhance={({ cancel }) => { if (!confirm(`Delete ${name}?`)) return cancel(); return async ({ result, update }) => { if (result.type === 'failure') flash(String(result.data?.error ?? "Couldn't delete."), true); else { savedJson = json; await update(); } }; }}>
							<button class="btn small danger">Delete template</button>
						</form>
					{/if}
				</div>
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
		background: var(--bg);
	}
	header {
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 10px 16px;
		background: var(--surface);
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
		font-size: var(--type-lead);
		font-weight: 600;
		border: 1px solid transparent;
		border-radius: var(--radius);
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
		font-size: var(--type-small);
	}
	.small {
		font-size: var(--type-small);
		margin: 0;
	}
	.inline {
		white-space: nowrap;
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: var(--type-label);
	}
	.inline select {
		padding: 6px 8px;
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	input[type='checkbox'] {
		accent-color: var(--brand-line);
	}
	.seg {
		display: flex;
		background: var(--bg);
		border-radius: var(--radius);
		padding: 3px;
	}
	.seg button {
		border: 0;
		background: none;
		padding: 5px 14px;
		border-radius: var(--radius);
		font-weight: 600;
		font-size: var(--type-label);
		color: var(--muted);
		cursor: pointer;
	}
	.seg button.on {
		color: var(--text);
	}
	.seg:not(.pill) button.on {
		background: var(--surface);
		color: var(--text);
		box-shadow: 0 0 0 1px var(--border), var(--shadow);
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
		background: var(--surface);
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
		font-size: var(--type-count);
		color: var(--muted);
		margin: 0 0 8px;
	}
	.tools {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 6px;
	}
	.tools button {
		justify-content: flex-start;
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 8px;
		border: 1px solid var(--border);
		background: var(--surface);
		border-radius: var(--radius);
		font-size: var(--type-small);
		font-weight: 600;
		cursor: pointer;
		color: var(--text);
	}
	.tools button:hover {
		border-color: var(--brand-line);
	}
	.pgrid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
		margin: 8px 0;
	}
	.pgrid label {
		display: flex;
		flex-direction: column;
		gap: 3px;
		font-size: var(--type-small);
		color: var(--muted);
		min-width: 0;
	}
	.pgrid .span {
		grid-column: span 2;
	}
	.pgrid input,
	.pgrid select {
		padding: 6px 8px;
		border: 1px solid var(--border-control);
		border-radius: var(--radius);
		font-size: var(--type-label);
		color: var(--text);
		min-width: 0;
	}
	.btn.small {
		padding: 5px 12px;
		font-size: var(--type-small);
	}
	.makedefault {
		margin-top: 10px;
	}
	.makedefault .btn {
		width: 100%;
		justify-content: center;
	}
	.tplactions {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}
	.tplactions .danger {
		color: var(--danger);
	}
	.layers ul {
		list-style: none;
		margin: 0 0 6px;
		padding: 0;
	}
	.layers li {
		display: flex;
		align-items: center;
		border-top: 2px solid transparent;
		border-bottom: 2px solid transparent;
	}
	.layers li.gap-above {
		border-top-color: var(--brand-line);
	}
	.layers li.gap-below {
		border-bottom-color: var(--brand-line);
	}
	.layers li.moving {
		opacity: 0.45;
	}
	.grip {
		cursor: grab;
		touch-action: none;
		color: var(--border-control);
		letter-spacing: -2px;
		padding: 6px 4px;
		user-select: none;
		font-size: var(--type-small);
	}
	ul.sorting,
	ul.sorting .grip {
		cursor: grabbing;
	}
	.marquee {
		position: absolute;
		border: 1px dashed var(--brand-line);
		background: color-mix(in srgb, var(--brand) 8%, transparent);
		pointer-events: none;
	}
	.grouprow {
		display: flex;
		gap: 8px;
	}
	.danger {
		color: var(--danger);
	}
	.layer {
		width: 100%;
		display: flex;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 8px;
		border: 0;
		background: none;
		border-radius: var(--radius);
		cursor: pointer;
		font-size: var(--type-label);
		text-align: left;
	}
	.layer:hover {
		background: var(--bg);
	}
	.layer.on {
		background: var(--brand-tint);
		font-weight: 600;
	}
	.lname {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.kind {
		color: var(--muted);
		font-size: var(--type-count);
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
		background: var(--surface);
		border-radius: var(--radius);
		width: 30px;
		height: 28px;
		cursor: pointer;
		font-size: var(--type-body);
	}
	.card {
		position: relative;
		border: 0;
		background: #fff;
		border-radius: var(--radius);
		box-shadow: 0 0 0 1px var(--border), var(--shadow-lg);
		touch-action: none;
		user-select: none;
	}
	.render {
		position: absolute;
		inset: 0;
		border-radius: var(--radius);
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
		outline: 1px dashed var(--brand-line);
	}
	.box.ingroup {
		outline: 2px solid var(--brand-line);
		outline-offset: 1px;
	}
	.card {
		touch-action: none;
	}
	.box.sel {
		outline: 1.5px solid var(--brand-line);
		z-index: 2;
	}
	.handle {
		position: absolute;
		width: 9px;
		height: 9px;
		background: var(--surface);
		border: 1.5px solid var(--brand-line);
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
		background: var(--text);
		color: var(--surface);
		font-size: var(--type-count);
		padding: 2px 6px;
		border-radius: var(--radius-s);
		white-space: nowrap;
		pointer-events: none;
	}
	.caption {
		margin: 14px 0 auto;
	}
	.eyebrow {
		font-size: var(--type-count);
		font-weight: 600;
		color: var(--brand-ink);
	}
	.ptitle {
		font-size: var(--type-heading);
		text-transform: none;
		letter-spacing: 0;
		color: var(--text);
		margin: 2px 0 0;
	}
	fieldset {
		border: 0;
		padding: 0;
		margin: 0;
	}
	legend,
	.field {
		font-size: var(--type-small);
		font-weight: 600;
		color: var(--text);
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
		font-size: var(--type-label);
	}
	.color {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.small-screen {
		display: none;
	}
	/* Tablets and phones: badge on top, then properties, then Add and Layers. */
	@media (max-width: 999px) {
		.designer {
			height: auto;
			min-height: 100dvh;
		}
		.body {
			flex-direction: column;
		}
		.stage {
			order: 1;
			flex: none;
			height: 62vh;
			min-height: 380px;
		}
		.right {
			order: 2;
		}
		.left {
			order: 3;
		}
		aside,
		.right {
			width: auto;
			box-shadow: 0 -1px 0 var(--border);
			overflow: visible;
		}
		.tools {
			grid-template-columns: repeat(4, 1fr);
		}
		.name {
			min-width: 0;
			width: 100%;
		}
		.title {
			flex: 1 1 180px;
		}
	}
	@media (max-width: 599px) {
		.small-screen {
			display: block;
			order: 0;
			margin: 0;
			padding: 8px 16px;
			background: var(--brand-tint);
			color: var(--brand-ink);
			font-size: var(--type-label);
			font-weight: 600;
		}
		.tools {
			grid-template-columns: 1fr 1fr;
		}
		.stage {
			height: 56vh;
		}
	}
	.color input {
		width: 36px;
		height: 28px;
		padding: 0;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: none;
	}
</style>

<script lang="ts">
	import { segmented } from '#lib/actions/segmented.ts';
	import { ELEMENT_LABELS, round, type Align } from '#lib/badge/edit.ts';
	import { BORDER_STYLES, FIELD_KEYS, FONTS, ROTATIONS, type BadgeData, type BadgeElement, type PhotoBorder, type Rotation, type TextStyle } from '#lib/badge/types.ts';
	import TokenEditor from './TokenEditor.svelte';

	let {
		el,
		customFields,
		sample = null,
		onchange,
		onalign,
		onlayer,
		onduplicate,
		ondelete,
		onreplaceimage
	}: {
		el: BadgeElement;
		customFields: string[];
		/** The preview person, to show what placeholders become. */
		sample?: BadgeData | null;
		onchange: (patch: Partial<BadgeElement>) => void;
		onalign: (how: Align) => void;
		onlayer: (dir: 1 | -1) => void;
		onduplicate: () => void;
		ondelete: () => void;
		onreplaceimage: () => void;
	} = $props();

	const WEIGHTS: [TextStyle['weight'], string][] = [[400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [800, 'Extra bold']];
	const fieldOptions = $derived([
		...Object.entries(FIELD_KEYS).map(([value, label]) => ({ value, label })),
		...customFields.map((k) => ({ value: `custom:${k}`, label: k }))
	]);

	/** Turning between flat and sideways swaps the box's width and height around its centre. */
	function setRotation(r: Rotation) {
		if (!('style' in el)) return;
		const was = el.style.rotate ?? 0;
		const flip = (was % 180 === 0) !== (r % 180 === 0);
		const box = flip ? { x: round(el.x + el.w / 2 - el.h / 2), y: round(el.y + el.h / 2 - el.w / 2), w: el.h, h: el.w } : {};
		onchange({ ...box, style: { ...el.style, rotate: r } } as Partial<BadgeElement>);
	}
	const ROTATION_LABELS: Record<Rotation, string> = { 0: 'None', 90: '90° ↻', 180: '180°', 270: '90° ↺' };

	const setStyle = (patch: Partial<TextStyle>) => {
		if ('style' in el) onchange({ style: { ...el.style, ...patch } } as Partial<BadgeElement>);
	};
	const setNum = (key: 'x' | 'y' | 'w' | 'h', v: number) => {
		if (Number.isFinite(v)) onchange({ [key]: round(Math.max(key === 'w' || key === 'h' ? 0 : -10, v)) });
	};
	const setBorder = (patch: Partial<PhotoBorder>) => {
		if (el.type === 'photo' && el.border) onchange({ border: { ...el.border, ...patch } });
	};
	/** Pro mode turns a data field into text with placeholders, starting from the field it showed. */
	function setPro(on: boolean) {
		if (el.type !== 'field') return;
		onchange((on ? { format: el.format ?? `{${el.field}}` } : { format: undefined }) as Partial<BadgeElement>);
	}
	const heading = $derived(
		el.name ?? (el.type === 'field' ? (el.format ? 'Pro format' : (fieldOptions.find((f) => f.value === el.field)?.label ?? el.field)) : ELEMENT_LABELS[el.type])
	);
</script>

<div>
	<span class="eyebrow">{ELEMENT_LABELS[el.type]}</span>
	<h2>{heading}</h2>
</div>

{#if el.type === 'text'}
	<TokenEditor label="Text" value={el.text} onchange={(v) => onchange({ text: v })} fields={fieldOptions} {sample} />
{:else if el.type === 'field'}
	{#if el.format !== undefined}
		<TokenEditor label="Format" value={el.format} onchange={(v) => onchange({ format: v } as Partial<BadgeElement>)} fields={fieldOptions} {sample} />
	{:else}
		<label class="f">Field
			<select value={el.field} onchange={(e) => onchange({ field: e.currentTarget.value } as Partial<BadgeElement>)}>
				{#each fieldOptions as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
			</select>
		</label>
	{/if}
	<label class="toggle" title="Mix your own text with fields, e.g. Grade {'{grade}'} · {'{buildingAbbr}'}">Pro mode <input type="checkbox" checked={el.format !== undefined} onchange={(e) => setPro(e.currentTarget.checked)} /></label>
{:else if el.type === 'barcode'}
	<label class="f">Field
		<select value={el.field} onchange={(e) => onchange({ field: e.currentTarget.value } as Partial<BadgeElement>)}>
			{#each fieldOptions as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
		</select>
	</label>
{/if}

{#if el.type === 'text' || el.type === 'field'}
	{@const s = el.style}
	<div class="two">
		<label class="f">Font
			<select value={s.font} onchange={(e) => setStyle({ font: e.currentTarget.value as TextStyle['font'] })}>{#each FONTS as f (f)}<option>{f}</option>{/each}</select>
		</label>
		<label class="f">Weight
			<select value={s.weight} onchange={(e) => setStyle({ weight: Number(e.currentTarget.value) as TextStyle['weight'] })}>{#each WEIGHTS as [w, l] (w)}<option value={w}>{l}</option>{/each}</select>
		</label>
		<label class="f">Size (pt)
			<input type="number" min="3" max="72" step="0.5" value={s.size} oninput={(e) => e.currentTarget.valueAsNumber > 0 && setStyle({ size: e.currentTarget.valueAsNumber })} />
		</label>
		<label class="f">Color
			<span class="color"><input type="color" value={s.color} oninput={(e) => setStyle({ color: e.currentTarget.value })} /><code>{s.color}</code></span>
		</label>
	</div>
	<div class="f">Align
		<div class="seg" use:segmented>
			{#each ['left', 'center', 'right'] as const as a (a)}
				<button class:on={s.align === a} aria-pressed={s.align === a} onclick={() => setStyle({ align: a })}>{a[0].toUpperCase() + a.slice(1)}</button>
			{/each}
		</div>
	</div>
	<div class="f">Rotate
		<div class="seg" use:segmented>
			{#each ROTATIONS as r (r)}
				<button class:on={(s.rotate ?? 0) === r} aria-pressed={(s.rotate ?? 0) === r} onclick={() => setRotation(r)}>{ROTATION_LABELS[r]}</button>
			{/each}
		</div>
	</div>
	<label class="f">Letter spacing (em)
		<input type="number" min="-0.1" max="0.5" step="0.01" value={s.letterSpacing} oninput={(e) => Number.isFinite(e.currentTarget.valueAsNumber) && setStyle({ letterSpacing: e.currentTarget.valueAsNumber })} />
	</label>
	<label class="toggle">Shrink long text to fit <input type="checkbox" checked={s.shrink} onchange={(e) => setStyle({ shrink: e.currentTarget.checked })} /></label>
	<label class="toggle">Uppercase <input type="checkbox" checked={s.uppercase} onchange={(e) => setStyle({ uppercase: e.currentTarget.checked })} /></label>
{/if}

{#if el.type === 'barcode'}
	<label class="f">Type
		<select value={el.symbology} onchange={(e) => onchange({ symbology: e.currentTarget.value as 'code128' })}>
			<option value="code128">Code 128 (letters and numbers)</option>
			<option value="code39">Code 39 (older scanners)</option>
		</select>
	</label>
{/if}

{#if el.type === 'qr'}
	<TokenEditor label="Content" rows={1} value={el.content} onchange={(v) => onchange({ content: v })} fields={fieldOptions} {sample} />
{/if}

{#if el.type === 'barcode' || el.type === 'qr'}
	<label class="f">Color
		<span class="color"><input type="color" value={el.color} oninput={(e) => onchange({ color: e.currentTarget.value })} /><code>{el.color}</code></span>
	</label>
	<p class="hint">Keep codes dark on a light background so scanners can read them.</p>
{/if}

{#if el.type === 'image'}
	<button class="btn" onclick={onreplaceimage}>{el.src ? 'Replace image' : 'Choose image'}</button>
	<label class="f">Fit
		<select value={el.fit} onchange={(e) => onchange({ fit: e.currentTarget.value as 'contain' })}>
			<option value="contain">Show whole image</option>
			<option value="cover">Fill the box</option>
		</select>
	</label>
{/if}

{#if el.type === 'rect'}
	<label class="toggle">Fill <input type="checkbox" checked={el.fill !== null} onchange={(e) => onchange({ fill: e.currentTarget.checked ? '#d38229' : null })} /></label>
	{#if el.fill !== null}
		<span class="color"><input type="color" value={el.fill} oninput={(e) => onchange({ fill: e.currentTarget.value })} aria-label="Fill color" /><code>{el.fill}</code></span>
	{/if}
	<label class="toggle">Border <input type="checkbox" checked={el.stroke !== null} onchange={(e) => onchange({ stroke: e.currentTarget.checked ? '#1b1b1d' : null, strokeWidth: e.currentTarget.checked ? Math.max(el.strokeWidth, 1) : el.strokeWidth })} /></label>
	{#if el.stroke !== null}
		<div class="two">
			<span class="color"><input type="color" value={el.stroke} oninput={(e) => onchange({ stroke: e.currentTarget.value })} aria-label="Border color" /><code>{el.stroke}</code></span>
			<label class="f">Width (pt)<input type="number" min="0.25" max="20" step="0.25" value={el.strokeWidth} oninput={(e) => e.currentTarget.valueAsNumber >= 0 && onchange({ strokeWidth: e.currentTarget.valueAsNumber })} /></label>
		</div>
	{/if}
{/if}

{#if el.type === 'photo'}
	<label class="toggle">Border <input type="checkbox" checked={!!el.border} onchange={(e) => onchange({ border: e.currentTarget.checked ? { style: 'solid', color: '#1b1b1d', width: 2, gap: 0 } : undefined })} /></label>
	{#if el.border}
		{@const b = el.border}
		<div class="two">
			<label class="f">Style
				<select value={b.style} onchange={(e) => setBorder({ style: e.currentTarget.value as PhotoBorder['style'] })}>
					{#each BORDER_STYLES as s (s)}<option value={s}>{s[0].toUpperCase() + s.slice(1)}</option>{/each}
				</select>
			</label>
			<label class="f">Color
				<span class="color"><input type="color" value={b.color} oninput={(e) => setBorder({ color: e.currentTarget.value })} /><code>{b.color}</code></span>
			</label>
			<label class="f">Width (pt)
				<input type="number" min="0.25" max="20" step="0.25" value={b.width} oninput={(e) => e.currentTarget.valueAsNumber > 0 && setBorder({ width: e.currentTarget.valueAsNumber })} />
			</label>
			<label class="f">Gap (pt)
				<input type="number" min="0" max="20" step="0.5" value={b.gap} oninput={(e) => e.currentTarget.valueAsNumber >= 0 && setBorder({ gap: e.currentTarget.valueAsNumber })} />
			</label>
		</div>
	{/if}
{/if}

{#if el.type === 'line'}
	<div class="two">
		<label class="f">Color<span class="color"><input type="color" value={el.stroke} oninput={(e) => onchange({ stroke: e.currentTarget.value })} /><code>{el.stroke}</code></span></label>
		<label class="f">Width (pt)<input type="number" min="0.25" max="20" step="0.25" value={el.strokeWidth} oninput={(e) => e.currentTarget.valueAsNumber > 0 && onchange({ strokeWidth: e.currentTarget.valueAsNumber })} /></label>
	</div>
	<div class="row">
		<button class="btn small" onclick={() => onchange({ h: 0 })}>Make horizontal</button>
		<button class="btn small" onclick={() => onchange({ w: 0 })}>Make vertical</button>
	</div>
{/if}

{#if el.type === 'photo' || el.type === 'image' || el.type === 'rect'}
	<label class="f">Corner radius (in)
		<input type="number" min="0" max="1" step="0.01" value={el.radius} oninput={(e) => e.currentTarget.valueAsNumber >= 0 && onchange({ radius: e.currentTarget.valueAsNumber })} />
	</label>
{/if}

<div class="f">Position (in)
	<div class="four">
		{#each ['x', 'y', 'w', 'h'] as const as k (k)}
			<label>{k.toUpperCase()}<input type="number" step="0.01" value={el[k].toFixed(3).replace(/\.?0+$/, '') || '0'} onchange={(e) => setNum(k, e.currentTarget.valueAsNumber)} /></label>
		{/each}
	</div>
</div>

<div class="f">Align to badge
	<div class="aligns">
		<button onclick={() => onalign('left')} title="Left edge">⇤</button>
		<button onclick={() => onalign('hcenter')} title="Center across">↔</button>
		<button onclick={() => onalign('right')} title="Right edge">⇥</button>
		<button onclick={() => onalign('top')} title="Top edge">⤒</button>
		<button onclick={() => onalign('vcenter')} title="Center down">↕</button>
		<button onclick={() => onalign('bottom')} title="Bottom edge">⤓</button>
	</div>
</div>

<label class="f">Layer name
	<input value={el.name ?? ''} placeholder="Optional" maxlength="60" oninput={(e) => onchange({ name: e.currentTarget.value || undefined })} />
</label>

<div class="row">
	<button class="btn small" onclick={() => onlayer(1)}>Bring forward</button>
	<button class="btn small" onclick={() => onlayer(-1)}>Send back</button>
</div>
<div class="row">
	<button class="btn small" onclick={onduplicate}>Duplicate</button>
	<button class="btn small danger" onclick={ondelete}>Delete element</button>
</div>

<style>
	.eyebrow {
		font-size: var(--type-count);
		font-weight: 600;
		color: var(--brand-ink);
	}
	h2 {
		font-size: var(--type-heading);
		margin: 2px 0 0;
		overflow-wrap: anywhere;
	}
	.f {
		display: flex;
		flex-direction: column;
		gap: 5px;
		font-size: var(--type-small);
		font-weight: 600;
		color: var(--text);
	}
	input:not([type='checkbox']):not([type='color']),
	select {
		font: inherit;
		font-weight: 400;
		font-size: var(--type-label);
		padding: 6px 8px;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		min-width: 0;
		width: 100%;
		box-sizing: border-box;
	}
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
		align-items: end;
	}
	.four {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 6px;
	}
	.four input:not([type="checkbox"]):not([type="color"]) {
		padding-inline: 6px 2px;
		appearance: textfield;
	}
	.four label {
		display: flex;
		flex-direction: column;
		gap: 3px;
		font-size: var(--type-count);
		color: var(--muted);
	}
	.color {
		display: flex;
		align-items: center;
		gap: 6px;
		font-weight: 400;
	}
	.color input {
		width: 32px;
		height: 28px;
		padding: 0;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: none;
		flex-shrink: 0;
	}
	code {
		font-size: var(--type-small);
	}
	.seg {
		display: flex;
		background: var(--bg);
		border-radius: var(--radius);
		padding: 3px;
	}
	.seg button {
		flex: 1;
		border: 0;
		background: none;
		padding: 5px 0;
		border-radius: var(--radius);
		font-weight: 600;
		font-size: var(--type-small);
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
	.toggle {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: var(--type-label);
	}
	.toggle input {
		accent-color: var(--brand-line);
		width: 16px;
		height: 16px;
	}
	.aligns {
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		gap: 4px;
	}
	.aligns button {
		border: 1px solid var(--border);
		background: var(--surface);
		border-radius: var(--radius);
		padding: 5px 0;
		cursor: pointer;
		font-size: var(--type-row);
	}
	.aligns button:hover {
		border-color: var(--brand-line);
	}
	.row {
		display: flex;
		gap: 8px;
	}
	.row .btn {
		flex: 1;
		justify-content: center;
	}
	.btn.small {
		padding: 6px 8px;
		font-size: var(--type-small);
	}
	.danger {
		color: var(--danger);
	}
	.hint {
		font-size: var(--type-small);
		color: var(--muted);
		margin: 0;
	}
</style>

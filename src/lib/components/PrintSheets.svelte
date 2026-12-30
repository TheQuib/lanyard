<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { bwipCodes } from '#lib/badge/codes.ts';
	import { fonts } from '#lib/badge/fonts.svelte.ts';
	import { canvasMeasure } from '#lib/badge/measure.ts';
	import { placement, readPrintSettings, type PrintSettings } from '#lib/badge/print-settings.ts';
	import { renderSide } from '#lib/badge/render.ts';
	import type { BadgeData, BadgeTemplate } from '#lib/badge/types.ts';

	type Job = { key: string; template: BadgeTemplate; data: BadgeData };
	let {
		jobs,
		title,
		autoPrint = true,
		blocked = null,
		onafterprint,
		panel
	}: {
		jobs: Job[];
		title: string;
		autoPrint?: boolean;
		/** Why printing can't start yet, e.g. a reprint reason is needed. */
		blocked?: string | null;
		onafterprint?: () => void;
		/** Extra controls shown under the toolbar (never printed). */
		panel?: Snippet;
	} = $props();

	function print() {
		if (blocked || !ready) return;
		window.print();
	}

	let settings = $state<PrintSettings | null>(null);
	let ready = $state(false);
	let missingPhotos = $derived(jobs.filter((j) => !j.data.photoUrl && hasPhotoElement(j.template)).length);

	function hasPhotoElement(t: BadgeTemplate) {
		return [t.front, t.back].some((s) => s?.elements.some((e) => e.type === 'photo'));
	}

	/** One printed page per side, in order: front, back, front, back… for duplex. */
	const pages = $derived.by(() => {
		if (!settings || !fonts.ready) return [];
		const out: { key: string; svg: string; style: string; page: { width: number; height: number } }[] = [];
		jobs.forEach((j, i) => {
			const sides = settings!.sides === 'both' && j.template.back ? (['front', 'back'] as const) : (['front'] as const);
			for (const side of sides) {
				const s = side === 'front' ? j.template.front : j.template.back!;
				const svg = renderSide(s, j.template.orientation, j.data, { measure: canvasMeasure, codes: bwipCodes, idPrefix: `j${i}${side[0]}` });
				const p = placement(j.template.orientation, settings!, side === 'back');
				out.push({ key: `${j.key}-${side}`, svg, ...p });
			}
		});
		return out;
	});
	const page = $derived(pages[0]?.page ?? { width: 3.375, height: 2.125 });

	onMount(async () => {
		settings = readPrintSettings();
		await document.fonts.ready;
		// Wait for every photo so none print blank.
		const urls = [...new Set(jobs.map((j) => j.data.photoUrl).filter((u): u is string => !!u))];
		await Promise.all(urls.map((u) => { const img = new Image(); img.src = u; return img.decode().catch(() => {}); }));
		ready = true;
		if (autoPrint && !blocked) setTimeout(print, 150);
	});
</script>

<svelte:window onafterprint={() => onafterprint?.()} />

<svelte:head>
	<title>{title}</title>
	{@html `<style>@page { size: ${page.width}in ${page.height}in; margin: 0 }</style>`}
</svelte:head>

<div class="toolbar">
	<div>
		<strong>{title}</strong>
		<span class="muted">{pages.length} {pages.length === 1 ? 'page' : 'pages'}{#if settings} · {settings.page === 'match' ? 'page matches badge' : `${settings.page} page`}{#if settings.offsetX || settings.offsetY} · offset {settings.offsetX}, {settings.offsetY} mm{/if}{/if}</span>
		{#if missingPhotos}<span class="warn">{missingPhotos} without a photo</span>{/if}
	</div>
	<div class="actions">
		<a class="btn" href="/print">Print settings</a>
		<button class="btn" onclick={() => window.close()}>Close</button>
		<button class="btn primary" onclick={print} disabled={!ready || !!blocked} title={blocked ?? undefined}>{ready ? 'Print' : 'Getting ready…'}</button>
	</div>
</div>
{#if panel}<div class="panel">{@render panel()}</div>{/if}

<main>
	{#each pages as p (p.key)}
		<section class="sheet" style:width="{p.page.width}in" style:height="{p.page.height}in">
			<div class="art" style={p.style}>{@html p.svg}</div>
		</section>
	{/each}
</main>

<style>
	:global(body) {
		margin: 0;
		background: var(--bg);
	}
	.toolbar {
		position: sticky;
		top: 0;
		z-index: 1;
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		justify-content: space-between;
		align-items: center;
		padding: 12px 20px;
		background: var(--surface);
		box-shadow: 0 1px 0 var(--border);
	}
	.toolbar div:first-child {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
		align-items: baseline;
	}
	.muted {
		color: var(--muted);
		font-size: var(--type-label);
	}
	.warn {
		color: var(--warn);
		font-size: var(--type-label);
		font-weight: 600;
	}
	.actions {
		margin: 0;
		display: flex;
		gap: 8px;
	}
	.panel {
		background: #fff;
		padding: 14px 20px;
		box-shadow: 0 1px 0 var(--border);
	}
	main {
		display: flex;
		flex-wrap: wrap;
		gap: 24px;
		padding: 24px;
		justify-content: center;
	}
	.sheet {
		position: relative;
		overflow: hidden;
		background: #fff;
		box-shadow: var(--shadow-lg);
	}
	.art {
		position: absolute;
		transform-origin: center;
		line-height: 0;
	}
	.art :global(svg) {
		width: 100%;
		height: 100%;
		display: block;
	}
	@media print {
		:global(html),
		:global(body) {
			background: none;
			margin: 0;
			padding: 0;
		}
		.toolbar,
		.panel {
			display: none;
		}
		main {
			display: block;
			padding: 0;
		}
		.sheet {
			box-shadow: none;
			break-after: page;
			page-break-after: always;
		}
		.sheet:last-child {
			break-after: auto;
			page-break-after: auto;
		}
		.art :global(svg) {
			-webkit-print-color-adjust: exact;
			print-color-adjust: exact;
		}
	}
</style>

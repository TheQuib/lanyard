<script lang="ts">
	import { bwipCodes } from '#lib/badge/codes.ts';
	import { fonts } from '#lib/badge/fonts.svelte.ts';
	import { canvasMeasure } from '#lib/badge/measure.ts';
	import { approximateMeasure, renderSide } from '#lib/badge/render.ts';
	import type { BadgeData, BadgeTemplate } from '#lib/badge/types.ts';

	let {
		template,
		data,
		side = 'front',
		placeholders = true,
		idPrefix = 'p',
		label
	}: {
		template: BadgeTemplate;
		data: BadgeData;
		side?: 'front' | 'back';
		placeholders?: boolean;
		idPrefix?: string;
		label?: string;
	} = $props();

	const svg = $derived.by(() => {
		const s = side === 'back' ? template.back : template.front;
		if (!s) return '';
		// Server render uses estimates; the browser re-renders with real font metrics.
		const measure = typeof document !== 'undefined' && fonts.ready ? canvasMeasure : approximateMeasure;
		return renderSide(s, template.orientation, data, { measure, codes: bwipCodes, placeholders, idPrefix: `${idPrefix}${side[0]}` });
	});
</script>

<div class="badge-art" role="img" aria-label={label ?? `${side === 'back' ? 'Back' : 'Front'} of badge for ${data.firstName} ${data.lastName}`}>
	{@html svg}
</div>

<style>
	.badge-art {
		line-height: 0;
	}
	.badge-art :global(svg) {
		width: 100%;
		height: auto;
		display: block;
	}
</style>

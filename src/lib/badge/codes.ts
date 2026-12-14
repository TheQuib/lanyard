import { toSVG } from 'bwip-js/browser';
import type { CodeRenderer } from './render.ts';

const cache = new Map<string, string | null>();

/** Barcodes and QR codes via bwip-js. Results are cached; invalid values return null. */
export const bwipCodes: CodeRenderer = (kind, text, color) => {
	const key = `${kind}|${color}|${text}`;
	if (cache.has(key)) return cache.get(key)!;
	let svg: string | null = null;
	try {
		svg = toSVG({
			bcid: kind,
			text,
			barcolor: color.replace('#', ''),
			...(kind === 'qrcode' ? { eclevel: 'M' } : { height: 10, includetext: false })
		} as Parameters<typeof toSVG>[0]);
	} catch {
		svg = null;
	}
	if (cache.size > 2000) cache.clear();
	cache.set(key, svg);
	return svg;
};

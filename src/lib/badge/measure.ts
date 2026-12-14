import { fontStack, type Measure } from './render.ts';

let ctx: CanvasRenderingContext2D | null = null;
const cache = new Map<string, number>();

/** Measures text with the browser's real fonts. Call after `document.fonts.ready`. */
export const canvasMeasure: Measure = (text, style, size) => {
	const key = `${style.font}|${style.weight}|${text}`;
	let perPx = cache.get(key);
	if (perPx === undefined) {
		ctx ??= document.createElement('canvas').getContext('2d');
		if (!ctx) return text.length * size * 0.56;
		ctx.font = `${style.weight} 100px ${fontStack(style.font)}`;
		perPx = ctx.measureText(text).width / 100;
		cache.set(key, perPx);
	}
	return perPx * size;
};

/** Forget measurements, e.g. once web fonts finish loading. */
export function resetMeasureCache(): void {
	cache.clear();
}

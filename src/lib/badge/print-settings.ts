import { CARD, type Orientation } from './types.ts';

/** Per-computer print settings, kept in the browser (each office has its own printer). */
export interface PrintSettings {
	/** Page the printer driver expects. "match" uses each badge's own orientation. */
	page: 'landscape' | 'portrait' | 'match';
	/** Some duplex printers feed the back upside down. */
	flipBack: boolean;
	/** Nudge, in millimetres. Positive moves right / down. */
	offsetX: number;
	offsetY: number;
	sides: 'both' | 'front';
}

export const DEFAULT_PRINT_SETTINGS: PrintSettings = { page: 'landscape', flipBack: false, offsetX: 0, offsetY: 0, sides: 'both' };
const KEY = 'lanyard.print';
const clampOffset = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-5, Math.min(5, Math.round(v * 10) / 10)) : 0);

export function readPrintSettings(): PrintSettings {
	try {
		const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
		return {
			page: ['landscape', 'portrait', 'match'].includes(raw.page) ? raw.page : DEFAULT_PRINT_SETTINGS.page,
			flipBack: raw.flipBack === true,
			offsetX: clampOffset(raw.offsetX),
			offsetY: clampOffset(raw.offsetY),
			sides: raw.sides === 'front' ? 'front' : 'both'
		};
	} catch {
		return { ...DEFAULT_PRINT_SETTINGS };
	}
}

export function savePrintSettings(s: PrintSettings): void {
	localStorage.setItem(KEY, JSON.stringify(s));
}

/** Where one badge side sits on the printed page. */
export function placement(badge: Orientation, settings: PrintSettings, back: boolean) {
	const pageOrientation = settings.page === 'match' ? badge : settings.page;
	const page = pageOrientation === 'portrait' ? { width: CARD.short, height: CARD.long } : { width: CARD.long, height: CARD.short };
	const size = badge === 'portrait' ? { width: CARD.short, height: CARD.long } : { width: CARD.long, height: CARD.short };
	const rotate = (pageOrientation !== badge ? 90 : 0) + (back && settings.flipBack ? 180 : 0);
	return {
		page,
		/** CSS for the badge SVG: centred on the page, rotated about its centre, then nudged. */
		style: `width:${size.width}in;height:${size.height}in;left:${(page.width - size.width) / 2}in;top:${(page.height - size.height) / 2}in;transform:translate(${settings.offsetX}mm,${settings.offsetY}mm) rotate(${rotate}deg)`
	};
}

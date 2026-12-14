import { cardSize, type BadgeElement, type Orientation, type TextStyle } from './types.ts';

/** Snap grid: 1/32 in. */
export const GRID = 1 / 32;
export const MIN_SIZE = 0.05;
export const PHOTO_RATIO = 5 / 4;

export const round = (v: number) => Math.round(v * 10000) / 10000;
export const snap = (v: number, on: boolean, step = GRID) => round(on ? Math.round(v / step) * step : v);

export const ELEMENT_LABELS: Record<BadgeElement['type'], string> = {
	text: 'Text',
	field: 'Data field',
	photo: 'Photo',
	image: 'Image',
	barcode: 'Barcode',
	qr: 'QR code',
	rect: 'Rectangle',
	line: 'Line'
};

const textStyle = (over: Partial<TextStyle> = {}): TextStyle => ({
	font: 'Inter', size: 9, weight: 600, color: '#1b1b1d', align: 'center', letterSpacing: 0, uppercase: false, shrink: true, ...over
});

export function newId(existing: { id: string }[]): string {
	const ids = new Set(existing.map((e) => e.id));
	let id: string;
	do id = Math.random().toString(36).slice(2, 8);
	while (ids.has(id));
	return id;
}

/** A new element of `type`, centred on the card. */
export function newElement(type: BadgeElement['type'], orientation: Orientation, existing: { id: string }[], src = ''): BadgeElement {
	const card = cardSize(orientation);
	const id = newId(existing);
	const at = (w: number, h: number) => ({ id, x: round((card.width - w) / 2), y: round((card.height - h) / 2), w, h });
	switch (type) {
		case 'text':
			return { ...at(1.25, 0.2), type, text: 'Text', style: textStyle() };
		case 'field':
			return { ...at(1.6, 0.22), type, field: 'lastName', style: textStyle({ size: 12, weight: 800 }) };
		case 'photo':
			return { ...at(1.0833, 1.3542), type, radius: 0.0625 };
		case 'image':
			return { ...at(0.6, 0.6), type, src, fit: 'contain', radius: 0 };
		case 'barcode':
			return { ...at(1.6, 0.25), type, symbology: 'code128', field: 'externalId', color: '#1b1b1d' };
		case 'qr':
			return { ...at(0.75, 0.75), type, content: '{externalId}', color: '#1b1b1d' };
		case 'rect':
			return { ...at(1, 0.5), type, fill: '#d38229', stroke: null, strokeWidth: 0, radius: 0 };
		case 'line':
			return { ...at(1.25, 0), type, stroke: '#1b1b1d', strokeWidth: 1 };
	}
}

export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
type Box = { x: number; y: number; w: number; h: number };

/** Resizes `start` by dragging `handle` by (dx, dy) inches. Photos keep the badge photo shape. */
export function resizeBox(start: Box, handle: Handle, dx: number, dy: number, opts: { snap: boolean; keepRatio?: number; allowZero?: boolean }): Box {
	const min = opts.allowZero ? 0 : MIN_SIZE;
	let { x, y, w, h } = start;
	const right = start.x + start.w;
	const bottom = start.y + start.h;
	if (handle.includes('e')) w = Math.max(min, snap(right + dx, opts.snap) - x);
	if (handle.includes('w')) {
		x = Math.min(right - min, snap(start.x + dx, opts.snap));
		w = right - x;
	}
	if (handle.includes('s')) h = Math.max(min, snap(bottom + dy, opts.snap) - y);
	if (handle.includes('n')) {
		y = Math.min(bottom - min, snap(start.y + dy, opts.snap));
		h = bottom - y;
	}
	if (opts.keepRatio) {
		// Width leads, except on the top and bottom handles.
		if (handle === 'n' || handle === 's') w = h / opts.keepRatio;
		else h = w * opts.keepRatio;
		if (handle.includes('n')) y = bottom - h;
		if (handle.includes('w')) x = right - w;
	}
	return { x: round(x), y: round(y), w: round(w), h: round(h) };
}

export type Align = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';

/** Aligns a box to the card. */
export function alignBox(box: Box, how: Align, orientation: Orientation): { x: number; y: number } {
	const card = cardSize(orientation);
	const x = how === 'left' ? 0 : how === 'hcenter' ? (card.width - box.w) / 2 : how === 'right' ? card.width - box.w : box.x;
	const y = how === 'top' ? 0 : how === 'vcenter' ? (card.height - box.h) / 2 : how === 'bottom' ? card.height - box.h : box.y;
	return { x: round(x), y: round(y) };
}

/** Moves an element one step up (toward the front) or down the stack. */
export function moveLayer<T>(list: T[], index: number, dir: 1 | -1): T[] {
	const to = index + dir;
	if (to < 0 || to >= list.length) return list;
	const out = [...list];
	[out[index], out[to]] = [out[to], out[index]];
	return out;
}

/** Swaps width and height of a side's layout when the card turns, keeping elements inside. */
export function rotateLayout(elements: BadgeElement[], to: Orientation): BadgeElement[] {
	const card = cardSize(to);
	return elements.map((e) => ({
		...e,
		x: round(Math.max(0, Math.min(e.x, card.width - e.w))),
		y: round(Math.max(0, Math.min(e.y, card.height - e.h)))
	}));
}

/** Shrinks an uploaded logo to at most `max` px and returns a data URL. */
export async function imageToDataUrl(file: Blob, max = 600): Promise<string> {
	const bitmap = await createImageBitmap(file);
	const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(bitmap.width * scale));
	canvas.height = Math.max(1, Math.round(bitmap.height * scale));
	canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const png = canvas.toDataURL('image/png');
	return png.length < 400_000 ? png : canvas.toDataURL('image/jpeg', 0.88);
}

/** Moves one item to a new index (after removing it), for drag-to-reorder. */
export function moveTo<T>(list: T[], from: number, to: number): T[] {
	if (from < 0 || from >= list.length) return list;
	const out = [...list];
	const [item] = out.splice(from, 1);
	out.splice(Math.max(0, Math.min(to, out.length)), 0, item);
	return out;
}


/** True when two boxes overlap (touching edges count). */
export const intersects = (a: Box, b: Box) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

/** Lines up several boxes with each other (not the card): returns new {x} or {y} per box. */
export function alignGroup(boxes: Box[], how: Align): { x?: number; y?: number }[] {
	const left = Math.min(...boxes.map((b) => b.x));
	const right = Math.max(...boxes.map((b) => b.x + b.w));
	const top = Math.min(...boxes.map((b) => b.y));
	const bottom = Math.max(...boxes.map((b) => b.y + b.h));
	return boxes.map((b) => {
		switch (how) {
			case 'left': return { x: round(left) };
			case 'hcenter': return { x: round((left + right) / 2 - b.w / 2) };
			case 'right': return { x: round(right - b.w) };
			case 'top': return { y: round(top) };
			case 'vcenter': return { y: round((top + bottom) / 2 - b.h / 2) };
			case 'bottom': return { y: round(bottom - b.h) };
		}
	});
}

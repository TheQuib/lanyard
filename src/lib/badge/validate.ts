import { BORDER_STYLES, cardSize, FIELD_KEYS, FONTS, ROTATIONS, type BadgeElement, type BadgeSide, type BadgeTemplate, type PhotoBorder, type TextStyle } from './types.ts';

export class TemplateError extends Error {}

export const MAX_ELEMENTS = 200;
/** Uploaded logos are stored inside the template as data URLs. */
export const MAX_IMAGE_CHARS = 700_000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, min: number, max: number, fallback: number) =>
	typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 10000) / 10000)) : fallback;
const str = (v: unknown, max: number, fallback = '') => (typeof v === 'string' ? v.slice(0, max) : fallback);
const bool = (v: unknown) => v === true;
const COLOR = /^#[0-9a-f]{6}$/i;
const color = (v: unknown, fallback: string) => (typeof v === 'string' && COLOR.test(v) ? v.toLowerCase() : fallback);
const colorOrNull = (v: unknown) => (typeof v === 'string' && COLOR.test(v) ? v.toLowerCase() : null);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback);

function field(v: unknown): string {
	if (typeof v !== 'string') return 'externalId';
	if (v in FIELD_KEYS) return v;
	if (/^custom:.{1,60}$/.test(v)) return v;
	return 'externalId';
}

function style(v: unknown): TextStyle {
	const s = isObj(v) ? v : {};
	return {
		font: oneOf(s.font, FONTS, 'Inter'),
		size: num(s.size, 3, 72, 10),
		weight: ([400, 500, 600, 700, 800] as const).find((w) => w === s.weight) ?? 400,
		color: color(s.color, '#1b1b1d'),
		align: oneOf(s.align, ['left', 'center', 'right'] as const, 'center'),
		letterSpacing: num(s.letterSpacing, -0.1, 0.5, 0),
		uppercase: bool(s.uppercase),
		shrink: s.shrink !== false,
		...(ROTATIONS.includes(s.rotate as never) && s.rotate !== 0 ? { rotate: s.rotate as TextStyle['rotate'] } : {})
	};
}

function photoBorder(v: Obj): PhotoBorder {
	return { style: oneOf(v.style, BORDER_STYLES, 'solid'), color: color(v.color, '#1b1b1d'), width: num(v.width, 0.25, 20, 2), gap: num(v.gap, 0, 20, 0) };
}

function image(v: unknown): string {
	if (typeof v !== 'string') return '';
	if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)) {
		if (v.length > MAX_IMAGE_CHARS) throw new TemplateError('That image is too big. Use one under 500 KB.');
		return v;
	}
	return '';
}

function element(v: unknown, i: number, w: number, h: number): BadgeElement | null {
	if (!isObj(v)) return null;
	const base = {
		id: str(v.id, 40) || `el${i}`,
		name: str(v.name, 60) || undefined,
		x: num(v.x, -w, w * 2, 0),
		y: num(v.y, -h, h * 2, 0),
		w: num(v.w, 0, w * 2, 0.5),
		h: num(v.h, 0, h * 2, 0.25)
	};
	if (!base.name) delete base.name;
	switch (v.type) {
		case 'text':
			return { ...base, type: 'text', text: str(v.text, 300), style: style(v.style) };
		case 'field':
			return {
				...base,
				type: 'field',
				field: field(v.field) as never,
				...(typeof v.format === 'string' && v.format.trim() ? { format: str(v.format, 300) } : {}),
				style: style(v.style)
			};
		case 'photo':
			return { ...base, type: 'photo', radius: num(v.radius, 0, 1, 0), ...(isObj(v.border) ? { border: photoBorder(v.border) } : {}) };
		case 'image':
			return { ...base, type: 'image', src: image(v.src), fit: oneOf(v.fit, ['contain', 'cover'] as const, 'contain'), radius: num(v.radius, 0, 1, 0) };
		case 'barcode':
			return { ...base, type: 'barcode', symbology: oneOf(v.symbology, ['code128', 'code39'] as const, 'code128'), field: field(v.field) as never, color: color(v.color, '#000000') };
		case 'qr':
			return { ...base, type: 'qr', content: str(v.content, 500, '{externalId}'), color: color(v.color, '#000000') };
		case 'rect':
			return { ...base, type: 'rect', fill: colorOrNull(v.fill), stroke: colorOrNull(v.stroke), strokeWidth: num(v.strokeWidth, 0, 20, 0), radius: num(v.radius, 0, 1, 0) };
		case 'line':
			return { ...base, type: 'line', stroke: color(v.stroke, '#000000'), strokeWidth: num(v.strokeWidth, 0.1, 20, 1) };
		default:
			return null;
	}
}

function side(v: unknown, w: number, h: number): BadgeSide {
	if (!isObj(v) || !Array.isArray(v.elements)) throw new TemplateError('The template is missing a side.');
	if (v.elements.length > MAX_ELEMENTS) throw new TemplateError(`A side can have at most ${MAX_ELEMENTS} elements.`);
	const seen = new Set<string>();
	const elements = v.elements.flatMap((e, i) => {
		const el = element(e, i, w, h);
		if (!el) return [];
		if (seen.has(el.id)) el.id = `${el.id}-${i}`;
		seen.add(el.id);
		return [el];
	});
	return { background: color(v.background, '#ffffff'), elements };
}

/** Checks and cleans a template from the designer. Unknown properties are dropped. */
export function parseTemplate(v: unknown): BadgeTemplate {
	if (!isObj(v)) throw new TemplateError("That isn't a template.");
	const orientation = oneOf(v.orientation, ['portrait', 'landscape'] as const, 'portrait');
	const { width, height } = cardSize(orientation);
	return { orientation, front: side(v.front, width, height), back: v.back == null ? null : side(v.back, width, height) };
}

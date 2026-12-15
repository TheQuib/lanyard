import { fieldValue, fillTokens } from './fields.ts';
import { cardSize, type BadgeData, type BadgeElement, type BadgeSide, type ImageElement, type Orientation, type PhotoBorder, type PhotoElement, type TextStyle } from './types.ts';

/** Internal drawing unit: CSS pixels, 96 per inch. */
export const DPI = 96;
const PT = DPI / 72;

/** Width of `text` in px at `sizePx`, not counting letter spacing. */
export type Measure = (text: string, style: TextStyle, sizePx: number) => number;

/** A 1-D or 2-D code drawn as SVG, or null if the value can't be encoded. */
export type CodeRenderer = (kind: 'code128' | 'code39' | 'qrcode', text: string, color: string) => string | null;

export interface RenderOptions {
	measure?: Measure;
	codes?: CodeRenderer;
	/** Show "Photo needed" and empty-code outlines (preview). Off for print. */
	placeholders?: boolean;
	/** Makes clip-path ids unique when several badges share a page. */
	idPrefix?: string;
}

const FONT_STACK: Record<string, string> = {
	Inter: "'Inter Variable', Inter, system-ui, sans-serif",
	Arial: 'Arial, Helvetica, sans-serif',
	Georgia: 'Georgia, serif',
	'Courier New': "'Courier New', monospace"
};

export const fontStack = (font: string) => FONT_STACK[font] ?? FONT_STACK.Inter;

/** Rough width when no browser is available (tests, server). */
export const approximateMeasure: Measure = (text, style, size) =>
	text.length * size * (style.weight >= 700 ? 0.6 : 0.56);

const esc = (s: string) =>
	s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const n = (v: number) => String(Math.round(v * 100) / 100);
const color = (c: string | null | undefined) => (c && /^#[0-9a-f]{3,8}$|^[a-z]+$/i.test(c) ? c : 'none');

/** Fits text into its box: shrinks the font if allowed, then squeezes as a last resort. */
export function layoutText(text: string, style: TextStyle, boxW: number, measure: Measure) {
	const base = style.size * PT;
	const spacing = (size: number) => style.letterSpacing * size * Math.max(0, text.length - 1);
	const width = (size: number) => measure(text, style, size) + spacing(size);
	let size = base;
	if (style.shrink && width(size) > boxW) size = Math.max(base * 0.5, (base * boxW) / width(base));
	const squeeze = width(size) > boxW + 0.5;
	return { size, squeeze };
}

function textEl(el: BadgeElement & { style: TextStyle }, raw: string, measure: Measure): string {
	const s = el.style;
	const text = s.uppercase ? raw.toUpperCase() : raw;
	if (!text) return '';
	const turn = s.rotate ?? 0;
	if (turn) {
		// Lay the text out in an unturned box around the same centre, then turn it into place.
		const sideways = turn === 90 || turn === 270;
		const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
		const lw = sideways ? el.h : el.w, lh = sideways ? el.w : el.h;
		const flat = { ...el, x: cx - lw / 2, y: cy - lh / 2, w: lw, h: lh, style: { ...s, rotate: 0 as const } };
		return `<g transform="rotate(${turn} ${n(cx * DPI)} ${n(cy * DPI)})">${textEl(flat, raw, measure)}</g>`;
	}
	const x = el.x * DPI;
	const w = el.w * DPI;
	const { size, squeeze } = layoutText(text, s, w, measure);
	const ls = s.letterSpacing * size;
	// letter-spacing also follows the last glyph; shift to keep the text visually aligned.
	const ax = s.align === 'left' ? x : s.align === 'right' ? x + w + ls : x + w / 2 + ls / 2;
	const anchor = s.align === 'left' ? 'start' : s.align === 'right' ? 'end' : 'middle';
	// Baseline that centres capital letters in the box.
	const y = el.y * DPI + (el.h * DPI) / 2 + size * 0.36;
	const fit = squeeze ? ` textLength="${n(w)}" lengthAdjust="spacingAndGlyphs"` : '';
	return `<text x="${n(ax)}" y="${n(y)}" font-family="${esc(fontStack(s.font))}" font-size="${n(size)}" font-weight="${s.weight}" fill="${color(s.color)}" text-anchor="${squeeze ? 'start' : anchor}"${ls ? ` letter-spacing="${n(ls)}"` : ''}${fit}${squeeze ? ` dx="${n(x - ax)}"` : ''}>${esc(text)}</text>`;
}

/** Places a bwip-js SVG inside a box. */
function nestCode(svg: string, el: BadgeElement, keepAspect: boolean): string {
	const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1];
	const body = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
	if (!viewBox) return '';
	return `<svg x="${n(el.x * DPI)}" y="${n(el.y * DPI)}" width="${n(el.w * DPI)}" height="${n(el.h * DPI)}" viewBox="${viewBox}" preserveAspectRatio="${keepAspect ? 'xMidYMid meet' : 'none'}">${body}</svg>`;
}

function placeholderBox(el: BadgeElement, label: string, radius = 0): string {
	const x = el.x * DPI, y = el.y * DPI, w = el.w * DPI, h = el.h * DPI;
	return `<rect x="${n(x + 0.75)}" y="${n(y + 0.75)}" width="${n(w - 1.5)}" height="${n(h - 1.5)}" rx="${n(radius)}" fill="none" stroke="#a4a5a5" stroke-width="1.5" stroke-dasharray="4 3"/>` +
		(label ? `<text x="${n(x + w / 2)}" y="${n(y + h / 2 + 3.5)}" font-family="${esc(fontStack('Inter'))}" font-size="10" fill="#5d5e60" text-anchor="middle">${esc(label)}</text>` : '');
}

/** A photo or image clipped to its box, or a placeholder. */
function picture(el: PhotoElement | ImageElement, data: BadgeData, o: Required<RenderOptions>, index: number, rx = el.radius * DPI, ry = rx): string {
	const x = el.x * DPI, y = el.y * DPI, w = el.w * DPI, h = el.h * DPI;
	const href = el.type === 'photo' ? data.photoUrl : el.src;
	if (!href) return o.placeholders ? placeholderBox(el, el.type === 'photo' ? 'Photo needed' : 'Image', rx) : '';
	const clip = `${o.idPrefix}c${index}`;
	const fit = el.type === 'image' && el.fit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice';
	const shape = `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(rx)}" ry="${n(ry)}"`;
	const bg = el.type === 'photo' ? `${shape} fill="#e9e5dd"/>` : '';
	return `<clipPath id="${clip}">${shape}/></clipPath>${bg}<image href="${esc(href)}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" preserveAspectRatio="${fit}" clip-path="url(#${clip})"/>`;
}

/** A photo's border, inside `el`'s box. Corners follow the photo's, including when a large radius makes it an oval. */
function photoBorder(el: PhotoElement, b: PhotoBorder): string {
	const x = el.x * DPI, y = el.y * DPI, w = el.w * DPI, h = el.h * DPI;
	const rx = Math.min(el.radius * DPI, w / 2), ry = Math.min(el.radius * DPI, h / 2);
	const sw = b.width * PT;
	/** One line of thickness `t` whose outer edge is `inset` inside the box. */
	const line = (inset: number, t: number, extra = '') => {
		const d = inset + t / 2;
		return `<rect x="${n(x + d)}" y="${n(y + d)}" width="${n(Math.max(0, w - d * 2))}" height="${n(Math.max(0, h - d * 2))}" rx="${n(Math.max(0, rx - d))}" ry="${n(Math.max(0, ry - d))}" fill="none" stroke="${color(b.color)}" stroke-width="${n(t)}"${extra}/>`;
	};
	/** A whole number of dashes around the photo, so the pattern meets itself evenly. `on` and `off` are in line widths. */
	const dashes = (on: number, off: number) => {
		const cx = Math.max(0, rx - sw / 2), cy = Math.max(0, ry - sw / 2);
		const around = 2 * (w - sw + (h - sw)) + (Math.PI - 4) * (cx + cy);
		const count = Math.max(1, Math.round(around / ((on + off) * sw)));
		return ` pathLength="${count * (on + off)}" stroke-dasharray="${on} ${off}"`;
	};
	switch (b.style) {
		case 'double':
			return line(0, sw / 3) + line((sw * 2) / 3, sw / 3);
		case 'dashed':
			return line(0, sw, dashes(3, 2));
		case 'dotted':
			return line(0, sw, ` stroke-linecap="round"${dashes(0, 2)}`);
		default:
			return line(0, sw);
	}
}

function element(el: BadgeElement, data: BadgeData, o: Required<RenderOptions>, index: number): string {
	const x = el.x * DPI, y = el.y * DPI, w = el.w * DPI, h = el.h * DPI;
	switch (el.type) {
		case 'text':
			return textEl(el, fillTokens(el.text, data), o.measure);
		case 'field':
			return textEl(el, el.format ? fillTokens(el.format, data) : fieldValue(data, el.field), o.measure);
		case 'rect': {
			const sw = el.strokeWidth * PT;
			return `<rect x="${n(x + sw / 2)}" y="${n(y + sw / 2)}" width="${n(Math.max(0, w - sw))}" height="${n(Math.max(0, h - sw))}" rx="${n(el.radius * DPI)}" fill="${color(el.fill)}" stroke="${color(el.stroke)}" stroke-width="${n(sw)}"/>`;
		}
		case 'line':
			return `<line x1="${n(x)}" y1="${n(y)}" x2="${n(x + w)}" y2="${n(y + h)}" stroke="${color(el.stroke)}" stroke-width="${n(el.strokeWidth * PT)}"/>`;
		case 'photo': {
			const b = el.border;
			// No photo and no placeholder: nothing prints, not even an empty frame.
			if (!b || (!data.photoUrl && !o.placeholders)) return picture(el, data, o, index);
			// Without a gap the photo stays full size under the border, so dashes have photo between them.
			const inset = b.gap > 0 ? ((b.width + b.gap) * PT) / DPI : 0;
			const inner = { ...el, x: el.x + inset, y: el.y + inset, w: Math.max(0, el.w - inset * 2), h: Math.max(0, el.h - inset * 2) };
			const rx = Math.max(0, Math.min(el.radius, el.w / 2) - inset), ry = Math.max(0, Math.min(el.radius, el.h / 2) - inset);
			return picture(inner, data, o, index, rx * DPI, ry * DPI) + photoBorder(el, b);
		}
		case 'image':
			return picture(el, data, o, index);
		case 'barcode':
		case 'qr': {
			const value = el.type === 'barcode' ? fieldValue(data, el.field) : fillTokens(el.content, data);
			const svg = value ? o.codes(el.type === 'qr' ? 'qrcode' : el.symbology, value, el.color) : null;
			if (!svg) return o.placeholders ? placeholderBox(el, value ? "Can't encode" : '') : '';
			return nestCode(svg, el, el.type === 'qr');
		}
	}
}

const noCodes: CodeRenderer = () => null;

/** Draws one side of a badge as a standalone SVG, sized in inches. */
export function renderSide(side: BadgeSide, orientation: Orientation, data: BadgeData, options: RenderOptions = {}): string {
	const o: Required<RenderOptions> = {
		measure: options.measure ?? approximateMeasure,
		codes: options.codes ?? noCodes,
		placeholders: options.placeholders ?? false,
		idPrefix: options.idPrefix ?? 'b'
	};
	const { width, height } = cardSize(orientation);
	const W = width * DPI, H = height * DPI;
	const body = side.elements.map((el, i) => element(el, data, o, i)).join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(W)} ${n(H)}" width="${width}in" height="${height}in" class="badge-svg"><rect width="${n(W)}" height="${n(H)}" fill="${color(side.background)}"/>${body}</svg>`;
}

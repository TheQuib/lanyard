import { DISTRICT, DISTRICT_CONTACT } from '#lib/config.ts';
import type { BadgeElement, BadgeTemplate, TextStyle } from './types.ts';

/** The mockup was drawn at 96 px per inch. */
const px = (v: number) => Math.round((v / 96) * 10000) / 10000;
/** Mockup px font sizes → points. */
const pt = (v: number) => (v * 72) / 96;

const ACCENT = '#d38229';
const INK = '#1b1b1d';
const MUTED = '#5d5e60';

const style = (over: Partial<TextStyle>): TextStyle => ({
	font: 'Inter',
	size: pt(10),
	weight: 400,
	color: INK,
	align: 'center',
	letterSpacing: 0,
	uppercase: false,
	shrink: false,
	...over
});

const box = (x: number, y: number, w: number, h: number) => ({ x: px(x), y: px(y), w: px(w), h: px(h) });

function front(): BadgeElement[] {
	return [
		{ id: 'band', name: 'Header band', type: 'rect', ...box(0, 0, 204, 44), fill: ACCENT, stroke: null, strokeWidth: 0, radius: 0 },
		{ id: 'mark-bg', name: 'District mark', type: 'rect', ...box(12, 10, 24, 24), fill: INK, stroke: null, strokeWidth: 0, radius: px(5) },
		{ id: 'mark', name: 'District mark text', type: 'text', ...box(12, 10, 24, 24), text: DISTRICT.mark, style: style({ size: pt(10), weight: 800, color: '#ffffff' }) },
		{ id: 'district', name: 'District name', type: 'text', ...box(44, 11, 104, 11), text: DISTRICT.shortName, style: style({ size: pt(9), weight: 800, align: 'left', letterSpacing: 0.08, uppercase: true, shrink: true }) },
		{ id: 'tagline', name: 'District tagline', type: 'text', ...box(44, 22, 104, 10), text: DISTRICT.tagline, style: style({ size: pt(8), weight: 500, align: 'left', shrink: true }) },
		{ id: 'year', name: 'School year', type: 'text', ...box(148, 17, 44, 10), text: '{schoolYear}', style: style({ size: pt(8), weight: 700, align: 'right' }) },
		{ id: 'photo', name: 'Photo', type: 'photo', ...box(50, 58, 104, 130), radius: px(6) },
		{ id: 'first', name: 'First name', type: 'field', ...box(12, 198, 180, 16), field: 'firstName', style: style({ size: pt(12), weight: 600, shrink: true }) },
		{ id: 'last', name: 'Last name', type: 'field', ...box(12, 214, 180, 21), field: 'lastName', style: style({ size: pt(17), weight: 800, letterSpacing: -0.01, shrink: true }) },
		{ id: 'role', name: 'Role line', type: 'field', ...box(12, 237, 180, 13), field: 'roleLine', style: style({ size: pt(9.5), color: MUTED, shrink: true }) },
		{ id: 'barcode', name: 'ID barcode', type: 'barcode', ...box(22, 278, 160, 24), symbology: 'code128', field: 'externalId', color: INK },
		{ id: 'barcode-text', name: 'ID under barcode', type: 'field', ...box(22, 305, 160, 10), field: 'externalId', style: style({ size: pt(8), weight: 500, letterSpacing: 0.2 }) }
	];
}

function back(): BadgeElement[] {
	const [line1, line2] = DISTRICT.nameLines;
	return [
		{ id: 'return', name: 'Return label', type: 'text', ...box(16, 18, 172, 12), text: 'If found, return to', style: style({ size: pt(9), color: MUTED }) },
		{ id: 'name1', name: 'District name line 1', type: 'text', ...box(16, 32, 172, 14), text: line1, style: style({ size: pt(11), weight: 700, shrink: true }) },
		{ id: 'name2', name: 'District name line 2', type: 'text', ...box(16, 46, 172, 14), text: line2, style: style({ size: pt(11), weight: 700, shrink: true }) },
		{ id: 'address', name: 'Address', type: 'text', ...box(16, 63, 172, 12), text: DISTRICT_CONTACT.address, style: style({ size: pt(9), color: MUTED, shrink: true }) },
		{ id: 'phone', name: 'Phone', type: 'text', ...box(16, 76, 172, 12), text: DISTRICT_CONTACT.phone, style: style({ size: pt(9), color: MUTED, shrink: true }) },
		{ id: 'qr', name: 'QR code', type: 'qr', ...box(60, 102, 84, 84), content: '{externalId}', color: INK },
		{ id: 'building', name: 'Building', type: 'field', ...box(16, 198, 172, 12), field: 'building', style: style({ size: pt(9), weight: 600, shrink: true }) },
		{ id: 'valid', name: 'Valid line', type: 'text', ...box(16, 211, 172, 11), text: 'Valid for the {schoolYear} school year', style: style({ size: pt(8), color: MUTED, shrink: true }) },
		{ id: 'band', name: 'Bottom band', type: 'rect', ...box(0, 314, 204, 10), fill: ACCENT, stroke: null, strokeWidth: 0, radius: 0 }
	];
}

/** Starting templates, matching the mockup. Seeded once; edit them in the designer. */
export function defaultTemplates(): { name: string; personType: 'student' | 'staff'; template: BadgeTemplate }[] {
	const make = (): BadgeTemplate => ({
		orientation: 'portrait',
		front: { background: '#ffffff', elements: front() },
		back: { background: '#ffffff', elements: back() }
	});
	return [
		{ name: 'Student badge', personType: 'student', template: make() },
		{ name: 'Staff badge', personType: 'staff', template: make() }
	];
}

const cached = new Map<string, BadgeTemplate>();

/** The hard-coded template for a person type (step 4; templates move to the database in step 5). */
export function defaultTemplateFor(type: 'student' | 'staff'): BadgeTemplate {
	if (!cached.has(type)) cached.set(type, defaultTemplates().find((t) => t.personType === type)!.template);
	return cached.get(type)!;
}

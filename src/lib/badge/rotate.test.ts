import { describe, expect, it } from 'vitest';
import { renderSide } from './render.ts';
import { parseTemplate } from './validate.ts';
import type { BadgeData } from './types.ts';
import type { TextElement } from './types.ts';
import { describeAudit } from '../audit-labels.ts';

const data = { firstName: 'Avery', lastName: 'Kowalski', externalId: '240318', type: 'student', grade: '9', title: null, building: 'HS', customFields: {}, photoId: null } as unknown as BadgeData;
const measure = (t: string, _s: unknown, size: number) => t.length * size * 0.5;
const text = (rotate?: 0 | 90 | 180 | 270): TextElement => ({
	id: 't', type: 'text', text: 'STUDENT', x: 0.1, y: 0.5, w: 0.3, h: 2,
	style: { font: 'Inter', size: 10, weight: 700, color: '#000000', align: 'center', letterSpacing: 0, uppercase: false, shrink: true, ...(rotate !== undefined ? { rotate } : {}) }
});
const svg = (el: TextElement) => renderSide({ background: '#ffffff', elements: [el] }, 'portrait', data, { measure });

describe('rotated text', () => {
	it('turns sideways text about the box centre and lays it out along the height', () => {
		const out = svg(text(270));
		// Centre: (0.1 + 0.15, 0.5 + 1) in → (24, 144) px at 96 dpi.
		expect(out).toContain('<g transform="rotate(270 24 144)">');
		// Laid out flat in a 2 in wide box, so 10pt text isn't squeezed or shrunk.
		expect(out).not.toContain('textLength');
		expect(out).toContain('font-size="13.33"');
	});
	it('leaves unturned text as before', () => {
		expect(svg(text())).not.toContain('<g transform');
		expect(svg(text(0))).not.toContain('<g transform');
	});
	it('keeps only valid quarter turns when saving', () => {
		const tpl = (rotate: unknown) => parseTemplate({ orientation: 'portrait', front: { background: '#ffffff', elements: [{ ...text(), style: { ...text().style, rotate } }] }, back: null });
		expect((tpl(90).front.elements[0] as TextElement).style.rotate).toBe(90);
		expect((tpl(45).front.elements[0] as TextElement).style).not.toHaveProperty('rotate');
		expect((tpl(0).front.elements[0] as TextElement).style).not.toHaveProperty('rotate');
	});
});

describe('import history lines', () => {
	it('describes people and photo imports', () => {
		expect(describeAudit('roster_import', { added: 2, updated: 1, deactivated: 0, file: 'vendor.csv' }, null)).toBe('Imported people from vendor.csv: 2 added, 1 updated, 0 marked inactive');
		expect(describeAudit('photo_import', { saved: 40, skipped: 0, failed: 1, unmatched: 3 }, null)).toBe('Imported photos: 40 saved, 1 failed, 3 not matched');
	});
});

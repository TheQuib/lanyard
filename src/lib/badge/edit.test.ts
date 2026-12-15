import { describe, expect, it } from 'vitest';
import { defaultTemplateFor } from './defaults.ts';
import { alignBox, moveLayer, newElement, PHOTO_RATIO, resizeBox, rotateLayout, snap } from './edit.ts';
import { parseTemplate, TemplateError } from './validate.ts';

describe('designer helpers', () => {
	it('snaps to 1/32 in', () => {
		expect(snap(0.51, true)).toBe(0.5);
		expect(snap(0.51, false)).toBe(0.51);
	});
	it('creates centred elements with unique ids', () => {
		const a = newElement('rect', 'portrait', []);
		expect(a).toMatchObject({ type: 'rect', x: 0.5625, y: 1.4375, w: 1, h: 0.5 });
		expect(newElement('line', 'portrait', [a]).id).not.toBe(a.id);
	});
	it('resizes from any handle and keeps a minimum size', () => {
		const box = { x: 1, y: 1, w: 1, h: 1 };
		expect(resizeBox(box, 'se', 0.5, 0.25, { snap: true })).toEqual({ x: 1, y: 1, w: 1.5, h: 1.25 });
		expect(resizeBox(box, 'nw', 0.5, 0.5, { snap: true })).toEqual({ x: 1.5, y: 1.5, w: 0.5, h: 0.5 });
		expect(resizeBox(box, 'w', 5, 0, { snap: false }).w).toBe(0.05);
		expect(resizeBox({ x: 0, y: 0, w: 1, h: 0 }, 'e', 0.5, 0, { snap: true, allowZero: true }).h).toBe(0);
	});
	it('keeps the photo shape', () => {
		const r = resizeBox({ x: 0, y: 0, w: 1, h: 1.25 }, 'se', 0.2, 0, { snap: false, keepRatio: PHOTO_RATIO });
		expect(r.h / r.w).toBeCloseTo(1.25);
		const top = resizeBox({ x: 0, y: 1, w: 1, h: 1.25 }, 'nw', -0.2, 0, { snap: false, keepRatio: PHOTO_RATIO });
		expect(top.y + top.h).toBeCloseTo(2.25);
	});
	it('aligns to the card', () => {
		const b = { x: 0.3, y: 0.3, w: 1, h: 0.5 };
		expect(alignBox(b, 'hcenter', 'portrait')).toEqual({ x: 0.5625, y: 0.3 });
		expect(alignBox(b, 'bottom', 'landscape')).toEqual({ x: 0.3, y: 1.625 });
	});
	it('reorders layers and keeps elements on the card when rotating', () => {
		expect(moveLayer([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
		expect(moveLayer([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
		const [moved] = rotateLayout([{ ...newElement('rect', 'portrait', []), y: 3 }], 'landscape');
		expect(moved.y + moved.h).toBeLessThanOrEqual(2.125);
	});
});

describe('parseTemplate', () => {
	it('accepts the default templates unchanged', () => {
		const t = defaultTemplateFor('student');
		expect(parseTemplate(JSON.parse(JSON.stringify(t)))).toEqual(t);
	});
	it('drops unknown elements and properties and fixes bad values', () => {
		const t = parseTemplate({
			orientation: 'sideways',
			front: {
				background: 'url(javascript:x)',
				elements: [
					{ type: 'script', id: 'a' },
					{ type: 'text', id: 'b', x: 'nope', y: 99, w: 1, h: 0.2, text: 'Hi', onclick: 'x', style: { size: 500, color: 'red', weight: 900, font: 'Comic Sans' } },
					{ type: 'field', id: 'b', field: 'password', style: {} },
					{ type: 'image', id: 'c', src: 'https://evil.example/x.png' }
				]
			},
			back: null
		});
		expect(t.orientation).toBe('portrait');
		expect(t.front.background).toBe('#ffffff');
		expect(t.front.elements.map((e) => e.type)).toEqual(['text', 'field', 'image']);
		const [text, field, image] = t.front.elements as any[];
		expect(text).not.toHaveProperty('onclick');
		expect(text).toMatchObject({ x: 0, y: 6.75, style: { size: 72, color: '#1b1b1d', weight: 400, font: 'Inter' } });
		expect(field).toMatchObject({ id: 'b-2', field: 'externalId' });
		expect(image.src).toBe('');
	});
	it('keeps photo borders and fixes bad values', () => {
		const photo = (border: unknown) => (parseTemplate({ front: { elements: [{ type: 'photo', border }] } }).front.elements[0] as any).border;
		const good = { style: 'dashed', color: '#d38229', width: 3, gap: 1.5 };
		expect(photo(good)).toEqual(good);
		expect(photo({ style: 'wavy', color: 'red"/>', width: 99, gap: -1 })).toEqual({ style: 'solid', color: '#1b1b1d', width: 20, gap: 0 });
		expect(photo(null)).toBeUndefined();
	});
	it('accepts custom fields and image data URLs, rejects huge images', () => {
		const t = parseTemplate({ front: { elements: [{ type: 'field', field: 'custom:Homeroom' }, { type: 'image', src: 'data:image/png;base64,AAAA' }] } });
		expect((t.front.elements[0] as any).field).toBe('custom:Homeroom');
		expect((t.front.elements[1] as any).src).toBe('data:image/png;base64,AAAA');
		expect(() => parseTemplate({ front: { elements: [{ type: 'image', src: `data:image/png;base64,${'A'.repeat(800_000)}` }] } })).toThrow(TemplateError);
		expect(() => parseTemplate({ front: {} })).toThrow('missing a side');
	});
});

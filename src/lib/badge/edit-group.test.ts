import { describe, expect, it } from 'vitest';
import { alignGroup, intersects, moveTo } from './edit.ts';

describe('designer group tools', () => {
	it('moves a layer to any position', () => {
		expect(moveTo(['a', 'b', 'c', 'd'], 0, 3)).toEqual(['b', 'c', 'd', 'a']);
		expect(moveTo(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
		expect(moveTo(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
	});
	it('finds boxes a selection rectangle touches', () => {
		const sel = { x: 0, y: 0, w: 1, h: 1 };
		expect(intersects(sel, { x: 0.5, y: 0.5, w: 2, h: 2 })).toBe(true);
		expect(intersects(sel, { x: 1.5, y: 0, w: 1, h: 1 })).toBe(false);
	});
	it('lines boxes up with each other', () => {
		const boxes = [{ x: 0.5, y: 0, w: 1, h: 1 }, { x: 1, y: 2, w: 0.5, h: 1 }];
		expect(alignGroup(boxes, 'left')).toEqual([{ x: 0.5 }, { x: 0.5 }]);
		expect(alignGroup(boxes, 'right')).toEqual([{ x: 0.5 }, { x: 1 }]);
		expect(alignGroup(boxes, 'bottom')).toEqual([{ y: 2 }, { y: 2 }]);
	});
});

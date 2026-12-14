import { describe, expect, it } from 'vitest';
import { safeNext } from './cookies.ts';

describe('safeNext', () => {
	it('keeps same-site paths', () => expect(safeNext('/print?x=1')).toBe('/print?x=1'));
	it('blocks other sites', () => {
		for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', '', null]) {
			expect(safeNext(bad)).toBe('/people');
		}
	});
});

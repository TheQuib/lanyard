import { describe, expect, it } from 'vitest';
import { resolveRole } from './roles.ts';

const groups = { admin: 'A-GROUP', operator: 'op-group', viewer: 'view-group' };

describe('resolveRole', () => {
	it('picks the highest matching role', () => {
		expect(resolveRole(['view-group', 'op-group'], groups)).toBe('operator');
		expect(resolveRole(['view-group', 'a-group', 'op-group'], groups)).toBe('admin');
	});
	it('ignores case', () => {
		expect(resolveRole(['OP-GROUP'], groups)).toBe('operator');
	});
	it('returns null with no match', () => {
		expect(resolveRole(['other'], groups)).toBeNull();
		expect(resolveRole([], groups)).toBeNull();
	});
	it('skips roles with no group configured', () => {
		expect(resolveRole(['view-group'], { viewer: 'view-group' })).toBe('viewer');
		expect(resolveRole([''], { admin: '' })).toBeNull();
	});
});

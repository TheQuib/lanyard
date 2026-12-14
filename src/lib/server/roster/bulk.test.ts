import { beforeEach, describe, expect, it } from 'vitest';
import { openSqlite } from '../db/sqlite.ts';
import { people, users, type User } from '../db/schema.ts';
import type { Platform } from '../platform.ts';
import { BulkError, bulkEdit, bulkSetActive, bulkTargets, readBulkChanges } from './bulk.ts';

let p: Platform;
let admin: User;
const op = { id: 'op', role: 'operator', buildings: ['HS'] } as unknown as User;
const form = (entries: [string, string][]) => {
	const f = new FormData();
	for (const [k, v] of entries) f.append(k, v);
	return f;
};

beforeEach(async () => {
	const h = openSqlite(':memory:', 'drizzle');
	p = { db: h.db, batch: h.batch } as unknown as Platform;
	[admin] = await p.db.insert(users).values({ entraOid: 'o', name: 'Dana', role: 'admin' }).returning();
	await p.db.insert(users).values({ id: 'op', entraOid: 'o2', name: 'Op', role: 'operator' });
	await p.db.insert(people).values([
		{ id: 'a', externalId: '1', type: 'student', firstName: 'A', lastName: 'A', building: 'HS', grade: '9', customFields: { Bus: '4' } },
		{ id: 'b', externalId: '2', type: 'student', firstName: 'B', lastName: 'B', building: 'HS', grade: '9' },
		{ id: 'c', externalId: '3', type: 'student', firstName: 'C', lastName: 'C', building: 'MS', grade: '7' }
	]);
});

describe('bulk tools', () => {
	it('changes only ticked fields and sets or clears custom fields', async () => {
		const f = form([['id', 'a'], ['id', 'b'], ['change', 'grade'], ['grade', '10'], ['change', 'custom:Bus'], ['custom:Bus', ''], ['change', 'custom:Locker'], ['custom:Locker', 'L1'], ['building', 'ignored']]);
		const ids = await bulkTargets(p.db, admin, null, f);
		await bulkEdit(p, admin, ids, readBulkChanges(f, admin, ['Bus', 'Locker']));
		const rows = await p.db.select().from(people);
		expect(rows.map((r) => [r.id, r.grade, r.building, r.customFields])).toEqual([
			['a', '10', 'HS', { Locker: 'L1' }],
			['b', '10', 'HS', { Locker: 'L1' }],
			['c', '7', 'MS', {}]
		]);
	});
	it('selects everyone matching filters, within an operator’s buildings', async () => {
		const ids = await bulkTargets(p.db, op, ['HS'], form([['all', '1'], ['filters', 'grade=9']]));
		expect(ids.sort()).toEqual(['a', 'b']);
		await expect(bulkTargets(p.db, op, ['HS'], form([['id', 'c']]))).rejects.toBeInstanceOf(BulkError);
		await bulkSetActive(p, op, ids, false);
		expect((await p.db.select().from(people)).filter((r) => !r.active).map((r) => r.id).sort()).toEqual(['a', 'b']);
	});
	it('refuses an empty change', async () => {
		await expect(bulkEdit(p, admin, ['a'], { custom: {} })).rejects.toThrow('Tick at least one');
	});
});

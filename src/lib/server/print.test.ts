import { beforeEach, describe, expect, it } from 'vitest';
import { openSqlite } from './db/sqlite.ts';
import { auditLog, people, printJobs, users, type User } from './db/schema.ts';
import type { Platform } from './platform.ts';
import { loadPrintPeople, logPrints, PrintError, recentBatches } from './print.ts';
import { defaultTemplatesByType, seedTemplates } from './templates.ts';

let p: Platform;
let op: User;
let tpl: string;

beforeEach(async () => {
	const h = openSqlite(':memory:', 'drizzle');
	p = { db: h.db, batch: h.batch, photos: null as never };
	[op] = await h.db.insert(users).values({ entraOid: 'o', name: 'Dana Op', role: 'operator', buildings: ['HS'] }).returning();
	await seedTemplates(h.db);
	tpl = (await defaultTemplatesByType(h.db)).student.id;
	await h.db.insert(people).values([
		{ id: 'a', externalId: '1', type: 'student', firstName: 'Avery', lastName: 'K', building: 'HS' },
		{ id: 'b', externalId: '2', type: 'student', firstName: 'Bo', lastName: 'L', building: 'HS' },
		{ id: 'm', externalId: '3', type: 'student', firstName: 'Mo', lastName: 'M', building: 'MS' }
	]);
});

const items = (...ids: string[]) => ids.map((personId) => ({ personId, templateId: tpl }));

describe('print log', () => {
	it('logs first prints as new, in one batch', async () => {
		const { count, batchId } = await logPrints(p, op, { items: items('a', 'b', 'a') });
		expect(count).toBe(2);
		const rows = await p.db.select().from(printJobs);
		expect(rows.map((r) => [r.personId, r.reason, r.batchId])).toEqual([['a', 'new', batchId], ['b', 'new', batchId]]);
		expect((await p.db.select().from(auditLog))[0]).toMatchObject({ action: 'print', target: batchId });
	});

	it('needs a reason for reprints and uses it only for them', async () => {
		await logPrints(p, op, { items: items('a') });
		await expect(logPrints(p, op, { items: items('a', 'b') })).rejects.toThrow('Pick why');
		await expect(logPrints(p, op, { items: items('a'), reason: 'because' })).rejects.toBeInstanceOf(PrintError);
		await logPrints(p, op, { items: items('a', 'b'), reason: 'replacement' });
		const rows = await p.db.select().from(printJobs);
		expect(rows.slice(1).map((r) => [r.personId, r.reason])).toEqual([['a', 'replacement'], ['b', 'new']]);
	});

	it('refuses people outside the operator\'s buildings and unknown templates', async () => {
		await expect(logPrints(p, op, { items: items('m') })).rejects.toMatchObject({ status: 403 });
		await expect(logPrints(p, op, { items: [{ personId: 'a', templateId: 'nope' }] })).rejects.toThrow('no longer exists');
		await expect(loadPrintPeople(p.db, op, [])).rejects.toMatchObject({ status: 400 });
		expect(await p.db.select().from(printJobs)).toHaveLength(0);
	});

	it('lists recent batches within scope', async () => {
		await logPrints(p, op, { items: items('a', 'b') });
		const admin = { ...op, role: 'admin', buildings: [] } as User;
		await logPrints(p, admin, { items: items('m') });
		const all = await recentBatches(p.db, null);
		expect(all.map((b) => b.count)).toEqual([1, 2]);
		expect(all[1]).toMatchObject({ printedBy: 'Dana Op', names: ['Avery K', 'Bo L'], reasons: ['new'] });
		expect((await recentBatches(p.db, ['HS'])).map((b) => b.count)).toEqual([2]);
		expect(await recentBatches(p.db, [])).toEqual([]);
	});
});

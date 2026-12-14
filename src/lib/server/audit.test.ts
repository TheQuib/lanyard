import { beforeEach, describe, expect, it } from 'vitest';
import { describeAudit } from '#lib/audit-labels.ts';
import { openSqlite } from './db/sqlite.ts';
import { people, users } from './db/schema.ts';
import { audit, listAudit, parseAuditFilters } from './audit.ts';
import type { AppDatabase } from './db/index.ts';

let db: AppDatabase;
let uid: string;
beforeEach(async () => {
	db = openSqlite(':memory:', 'drizzle').db;
	[{ id: uid }] = await db.insert(users).values({ entraOid: 'o', name: 'Dana', role: 'admin' }).returning();
	await db.insert(people).values({ id: 'p', externalId: '1', type: 'student', firstName: 'Avery', lastName: 'Kowalski' });
});

describe('audit log', () => {
	it('describes actions in plain language', () => {
		expect(describeAudit('print', { count: 24, reprints: 2, reason: 'replacement' }, null)).toBe('Printed 24 badges (2 reprints: replacement)');
		expect(describeAudit('person_update', { fields: ['grade'] }, 'Avery K')).toBe('Edited Avery K: grade');
		expect(describeAudit('mystery_thing', null, null)).toBe('mystery thing');
	});

	it('lists newest first with names, filters and pages', async () => {
		await audit(db, { userId: uid, action: 'sign_in' });
		await new Promise((r) => setTimeout(r, 5));
		await audit(db, { userId: uid, action: 'photo_save', target: 'p', details: { source: 'capture' } });
		const all = await listAudit(db, parseAuditFilters(new URLSearchParams()));
		expect(all.entries.map((e) => [e.who, e.what])).toEqual([['Dana', 'Saved a photo for Avery Kowalski'], ['Dana', 'Signed in']]);
		expect(all.entries[0].personId).toBe('p');
		expect((await listAudit(db, parseAuditFilters(new URLSearchParams('group=photos')))).entries).toHaveLength(1);
		const page1 = await listAudit(db, parseAuditFilters(new URLSearchParams()), 1);
		expect(page1.more).toBe(true);
		const page2 = await listAudit(db, { group: null, userId: null, before: page1.entries[0].at }, 1);
		expect(page2.entries[0].what).toBe('Signed in');
	});
});

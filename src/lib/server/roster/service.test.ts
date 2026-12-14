import { describe, expect, it } from 'vitest';
import { asc } from 'drizzle-orm';
import type { ImportMapping } from '#lib/roster/mapping.ts';
import { openSqlite } from '../db/sqlite.ts';
import { buildings, people } from '../db/schema.ts';
import { applyImport, previewImport } from './service.ts';

const mapping: ImportMapping = {
	columns: { ID: 'externalId', First: 'firstName', Last: 'lastName', Grade: 'grade' },
	fixedType: 'student',
	fixedBuilding: 'High School'
};

describe('import service', () => {
	it('previews then applies, and a second full import deactivates missing people', async () => {
		const h = openSqlite(':memory:', 'drizzle');
		const platform = { db: h.db, batch: h.batch, photos: null as never };
		await h.db.insert(buildings).values({ name: 'High School', abbreviation: 'HS' });

		const first = 'ID,First,Last,Grade\n1,Avery,Kowalski,10\n2,Marcus,Bell,9\n3,Priya,Natarajan,12';
		const preview = await previewImport(h.db, first, mapping, true);
		expect(preview.add.count).toBe(3);
		expect(await h.db.select().from(people)).toHaveLength(0);

		expect(await applyImport(platform, first, mapping, true)).toEqual({ added: 3, updated: 0, deactivated: 0, skipped: 0 });

		const second = 'ID,First,Last,Grade\n1,Avery,Kowalski,11\n2,Marcus,Bell,9\n4,Ethan,Shaffer,9';
		expect(await applyImport(platform, second, mapping, true)).toEqual({ added: 1, updated: 1, deactivated: 1, skipped: 0 });

		const rows = await h.db.select().from(people).orderBy(asc(people.externalId));
		expect(rows.map((r) => [r.externalId, r.grade, r.active])).toEqual([
			['1', '11', true],
			['2', '9', true],
			['3', '12', false],
			['4', '9', true]
		]);
	});

	it('rolls back everything if one write fails', async () => {
		const h = openSqlite(':memory:', 'drizzle');
		await expect(
			h.batch([
				h.db.insert(people).values({ externalId: 'x', type: 'student', firstName: 'A', lastName: 'B' }) as never,
				h.db.insert(people).values({ externalId: 'x', type: 'student', firstName: 'C', lastName: 'D' }) as never
			])
		).rejects.toThrow();
		expect(await h.db.select().from(people)).toHaveLength(0);
	});
});

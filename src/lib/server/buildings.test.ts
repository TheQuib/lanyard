import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { openSqlite } from './db/sqlite.ts';
import { buildings, importMappings, people, users, type User } from './db/schema.ts';
import type { Platform } from './platform.ts';
import { addBuilding, BuildingError, deleteBuilding, listBuildings, updateBuilding } from './buildings.ts';
import { buildingVariants, matchBuilding } from '#lib/buildings.ts';
import { applyImport, previewImport } from './roster/service.ts';
import { ImportError } from './roster/import.ts';

let p: Platform;
let admin: User;
beforeEach(async () => {
	const h = openSqlite(':memory:', 'drizzle');
	p = { db: h.db, batch: h.batch } as unknown as Platform;
	[admin] = await p.db.insert(users).values({ entraOid: 'o', name: 'Dana', role: 'admin' }).returning();
});

describe('buildings', () => {
	it('falls back from abbreviation to short name to name', () => {
		expect(buildingVariants({ name: 'Jersey Shore Area High School', shortName: 'Jersey Shore HS', abbreviation: 'JSHS' }, null)).toEqual({ short: 'Jersey Shore HS', abbr: 'JSHS' });
		expect(buildingVariants({ name: 'Avis Elementary', shortName: null, abbreviation: null }, null)).toEqual({ short: 'Avis Elementary', abbr: 'Avis Elementary' });
		expect(buildingVariants(undefined, 'Old Name')).toEqual({ short: 'Old Name', abbr: 'Old Name' });
	});

	it('matches any of the names, ignoring case and spacing', () => {
		const list = [{ name: 'Jersey Shore Area High School', shortName: 'Jersey Shore HS', abbreviation: 'JSHS' }];
		expect(matchBuilding(list, ' jshs ')?.name).toBe('Jersey Shore Area High School');
		expect(matchBuilding(list, 'jersey  shore hs')?.name).toBe('Jersey Shore Area High School');
		expect(matchBuilding(list, 'JSMS')).toBeUndefined();
	});

	it("won't let two buildings share a name, short name or abbreviation", async () => {
		await addBuilding(p.db, admin, { name: 'Jersey Shore Area High School', abbreviation: 'JSHS' });
		await expect(addBuilding(p.db, admin, { name: 'jshs' })).rejects.toBeInstanceOf(BuildingError);
		await expect(addBuilding(p.db, admin, { name: 'Middle School', abbreviation: 'JSHS' })).rejects.toThrow(/already used/);
	});

	it('renames through people, operators and saved import choices', async () => {
		const id = await addBuilding(p.db, admin, { name: 'High School' });
		await p.db.insert(people).values({ externalId: '1', type: 'student', firstName: 'A', lastName: 'B', building: 'High School' });
		const [op] = await p.db.insert(users).values({ entraOid: 'op', name: 'Op', role: 'operator', buildings: ['High School'] }).returning();
		await p.db.insert(importMappings).values({ name: 'm', mapping: { columns: {}, fixedType: null, fixedBuilding: 'High School' } });

		await updateBuilding(p, admin, id, { name: 'Jersey Shore Area High School', shortName: 'JS High', abbreviation: 'JSHS' });

		expect((await p.db.select().from(people))[0].building).toBe('Jersey Shore Area High School');
		expect((await p.db.select().from(users).where(eq(users.id, op.id)))[0].buildings).toEqual(['Jersey Shore Area High School']);
		expect((await p.db.select().from(importMappings))[0].mapping.fixedBuilding).toBe('Jersey Shore Area High School');
	});

	it('deletes only an empty building', async () => {
		const id = await addBuilding(p.db, admin, { name: 'High School' });
		await p.db.insert(people).values({ externalId: '1', type: 'student', firstName: 'A', lastName: 'B', building: 'High School' });
		await expect(deleteBuilding(p, admin, id)).rejects.toThrow(/still has 1 person/);
		await p.db.update(people).set({ building: null });
		await deleteBuilding(p, admin, id);
		expect(await listBuildings(p.db)).toEqual([]);
	});

	it('imports match buildings by abbreviation and stop on unknown ones', async () => {
		await addBuilding(p.db, admin, { name: 'Jersey Shore Area High School', abbreviation: 'JSHS' });
		const mapping = { columns: { ID: 'externalId', First: 'firstName', Last: 'lastName', School: 'building' } as const, fixedType: 'student' as const, fixedBuilding: null };
		const csv = 'ID,First,Last,School\n1,Ana,Diaz,jshs\n2,Ben,Ode,Jersy Shore MS\n3,Cy,Fox,Jersy Shore MS';

		const preview = await previewImport(p.db, csv, mapping, false);
		expect(preview.unknownBuildings).toEqual([{ name: 'Jersy Shore MS', count: 2 }]);
		await expect(applyImport(p, csv, mapping, false)).rejects.toBeInstanceOf(ImportError);
		expect(await p.db.select().from(people)).toHaveLength(0);

		const done = await applyImport(p, csv, mapping, false, { addBuildings: true, user: admin });
		expect(done).toMatchObject({ added: 3, buildingsAdded: ['Jersy Shore MS'] });
		const rows = await p.db.select({ id: people.externalId, b: people.building }).from(people);
		expect(rows.find((r) => r.id === '1')?.b).toBe('Jersey Shore Area High School');
		expect((await p.db.select().from(buildings)).map((b) => b.name).sort()).toEqual(['Jersey Shore Area High School', 'Jersy Shore MS']);
	});
});

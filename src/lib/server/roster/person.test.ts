import { beforeEach, describe, expect, it } from 'vitest';
import { openSqlite } from '../db/sqlite.ts';
import type { AppDatabase } from '../db/index.ts';
import { buildings, people, type User } from '../db/schema.ts';
import { readPersonForm } from './person.ts';

let db: AppDatabase;
const admin = { role: 'admin', buildings: [] } as unknown as User;
const operator = { role: 'operator', buildings: ['HS'] } as unknown as User;

const form = (fields: Record<string, string | string[]>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x);
	return f;
};
const valid = { type: 'student', externalId: '555', firstName: ' Ana ', lastName: 'Diaz', building: 'HS', grade: '07' };

beforeEach(async () => {
	db = openSqlite(':memory:', 'drizzle').db;
	await db.insert(buildings).values([{ name: 'HS', shortName: 'High', abbreviation: 'JSHS' }, { name: 'MS' }]);
	await db.insert(people).values({ id: 'x', externalId: 'ABC', type: 'staff', firstName: 'Pat', lastName: 'Lee' });
});

describe('readPersonForm', () => {
	it('cleans values and builds custom fields', async () => {
		const { input, errors } = await readPersonForm(db, form({ ...valid, customKey: ['Homeroom', 'Bus'], customValue: ['204', ''] }), admin, null);
		expect(errors).toEqual({});
		expect(input).toMatchObject({ firstName: 'Ana', grade: '7', customFields: { Homeroom: '204' }, active: true });
	});
	it('requires names and ID', async () => {
		const { errors } = await readPersonForm(db, form({ type: 'student' }), admin, null);
		expect(Object.keys(errors).sort()).toEqual(['externalId', 'firstName', 'lastName']);
	});
	it('blocks a duplicate ID, ignoring case, but not on the same person', async () => {
		expect((await readPersonForm(db, form({ ...valid, externalId: 'abc' }), admin, null)).errors.externalId).toBe('Pat Lee already has this ID.');
		expect((await readPersonForm(db, form({ ...valid, externalId: 'abc' }), admin, 'x')).errors.externalId).toBeUndefined();
	});
	it('keeps operators to their buildings', async () => {
		expect((await readPersonForm(db, form({ ...valid, building: 'MS' }), operator, null)).errors.building).toBe('Pick one of your buildings.');
		expect((await readPersonForm(db, form(valid), operator, null)).input).not.toBeNull();
	});
	it('only takes buildings on the list, matched by any of their names', async () => {
		expect((await readPersonForm(db, form({ ...valid, building: 'jshs' }), admin, null)).input?.building).toBe('HS');
		expect((await readPersonForm(db, form({ ...valid, building: '' }), admin, null)).input?.building).toBeNull();
		expect((await readPersonForm(db, form({ ...valid, building: 'Hgh School' }), admin, null)).errors.building).toMatch(/isn't a building/);
	});
	it('rejects repeated custom field names', async () => {
		const { errors } = await readPersonForm(db, form({ ...valid, customKey: ['Bus', 'bus'], customValue: ['1', '2'] }), admin, null);
		expect(errors.custom).toBe('“bus” is listed twice.');
	});
});

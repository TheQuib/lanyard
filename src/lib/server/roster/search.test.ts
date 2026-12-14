import { beforeEach, describe, expect, it } from 'vitest';
import { openSqlite } from '../db/sqlite.ts';
import type { AppDatabase } from '../db/index.ts';
import { people, printJobs, templates, users } from '../db/schema.ts';
import { compareGrades, getPersonInScope, parseFilters, scopeCounts, searchPeople } from './search.ts';
import { buildingScope } from '../scope.ts';

let db: AppDatabase;
const filters = (qs = '') => parseFilters(new URLSearchParams(qs));

beforeEach(async () => {
	db = openSqlite(':memory:', 'drizzle').db;
	await db.insert(people).values([
		{ id: 'a', externalId: '240318', type: 'student', firstName: 'Avery', lastName: 'Kowalski', building: 'HS', grade: '10', photoId: 'ph1' },
		{ id: 'b', externalId: '240412', type: 'student', firstName: 'Marcus', lastName: 'Bell', building: 'HS', grade: '9' },
		{ id: 'c', externalId: 'S-1042', type: 'staff', firstName: 'Dana', lastName: 'Whitmer', building: 'HS', title: 'Science', photoId: 'ph2' },
		{ id: 'd', externalId: '100', type: 'student', firstName: 'Kim', lastName: 'Ortiz', building: 'MS', grade: 'K' },
		{ id: 'e', externalId: '101', type: 'student', firstName: 'Old', lastName: 'Student', building: 'HS', grade: '12', active: false }
	]);
	const [u] = await db.insert(users).values({ entraOid: 'o', name: 'Op', role: 'operator', buildings: ['HS'] }).returning();
	const [t] = await db.insert(templates).values({ name: 'T', personType: 'student', front: { background: '#ffffff', elements: [] } }).returning();
	await db.insert(printJobs).values([
		{ personId: 'a', templateId: t.id, printedBy: u.id, reason: 'new', printedAt: new Date('2026-08-26') },
		{ personId: 'a', templateId: t.id, printedBy: u.id, reason: 'replacement', printedAt: new Date('2026-12-10') }
	]);
});

describe('searchPeople', () => {
	it('sorts by last name and scopes to buildings', async () => {
		const { rows, total } = await searchPeople(db, ['HS'], filters());
		expect(rows.map((r) => r.lastName)).toEqual(['Bell', 'Kowalski', 'Whitmer']);
		expect(total).toBe(3);
	});
	it('matches every word against name or ID', async () => {
		expect((await searchPeople(db, null, filters('q=avery kow'))).rows.map((r) => r.id)).toEqual(['a']);
		expect((await searchPeople(db, null, filters('q=s-10'))).rows.map((r) => r.id)).toEqual(['c']);
		expect((await searchPeople(db, null, filters('q=%25'))).rows).toEqual([]);
	});
	it('filters by type, grade, photo and printing', async () => {
		expect((await searchPeople(db, null, filters('type=staff'))).rows.map((r) => r.id)).toEqual(['c']);
		expect((await searchPeople(db, null, filters('grade=9'))).rows.map((r) => r.id)).toEqual(['b']);
		expect((await searchPeople(db, null, filters('photo=missing'))).rows.map((r) => r.id)).toEqual(['b', 'd']);
		expect((await searchPeople(db, ['HS'], filters('printed=no'))).rows.map((r) => r.id)).toEqual(['b', 'c']);
		expect((await searchPeople(db, null, filters('status=inactive'))).rows.map((r) => r.id)).toEqual(['e']);
	});
	it('reports the latest print and its reason', async () => {
		const a = (await searchPeople(db, null, filters('q=avery'))).rows[0];
		expect(a.lastPrintedAt).toBe(new Date('2026-12-10').getTime());
		expect(a.lastReason).toBe('replacement');
	});
});

describe('scopeCounts', () => {
	it('counts active people in scope', async () => {
		expect(await scopeCounts(db, ['HS'])).toEqual({ total: 3, needsPhoto: 1, notPrinted: 2, grades: ['9', '10'] });
		expect((await scopeCounts(db, null)).grades).toEqual(['K', '9', '10']);
		expect((await scopeCounts(db, [])).total).toBe(0);
	});
});

describe('scope', () => {
	const op = { role: 'operator', buildings: ['HS', 'MS'] } as never;
	const admin = { role: 'admin', buildings: [] } as never;
	it('keeps operators inside their buildings', async () => {
		expect(buildingScope(op, 'HS')).toEqual(['HS']);
		expect(buildingScope(op, 'Elementary')).toEqual(['HS', 'MS']);
		expect(await getPersonInScope(db, buildingScope(op, 'HS'), 'd')).toBeNull();
	});
	it('lets admins see everything', () => {
		expect(buildingScope(admin, 'All buildings')).toBeNull();
		expect(buildingScope(admin, 'MS')).toEqual(['MS']);
	});
});

it('orders grades naturally', () => {
	expect(['10', 'K', '9', 'PK', '12', 'Adult'].sort(compareGrades)).toEqual(['PK', 'K', '9', '10', '12', 'Adult']);
});

import type { Cookies } from '@sveltejs/kit';
import { expect, it } from 'vitest';
import { openSqlite } from './db/sqlite.ts';
import { buildings, type User } from './db/schema.ts';
import { buildingChoice } from './scope.ts';

const { db } = openSqlite(':memory:', 'drizzle');
await db.insert(buildings).values([{ name: 'Middle School' }, { name: 'High School' }]);

const jar = (saved?: string) => ({ get: () => saved }) as unknown as Cookies;
const user = (role: string, names: string[] = []) => ({ role, buildings: names }) as unknown as User;

it('starts on all buildings, and keeps a saved pick', async () => {
	expect(await buildingChoice(db, user('admin'), jar())).toEqual({
		options: ['All buildings', 'High School', 'Middle School'],
		building: 'All buildings'
	});
	expect((await buildingChoice(db, user('admin'), jar('High School'))).building).toBe('High School');
	expect((await buildingChoice(db, user('admin'), jar('Gone'))).building).toBe('All buildings');
});

it('offers operators all only when they have several buildings', async () => {
	expect((await buildingChoice(db, user('operator', ['MS', 'HS']), jar())).building).toBe('All buildings');
	expect(await buildingChoice(db, user('operator', ['HS']), jar())).toEqual({ options: ['HS'], building: 'HS' });
	expect(await buildingChoice(db, user('operator'), jar())).toEqual({ options: [], building: null });
});

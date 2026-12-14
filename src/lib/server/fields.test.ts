import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { openSqlite } from './db/sqlite.ts';
import { people, users, type User } from './db/schema.ts';
import { addField, deleteField, ensureFields, FieldError, fieldUsage, listFields, renameField } from './fields.ts';
import type { AppDatabase } from './db/index.ts';

let db: AppDatabase;
let admin: User;
beforeEach(async () => {
	db = openSqlite(':memory:', 'drizzle').db;
	[admin] = await db.insert(users).values({ entraOid: 'o', name: 'Dana', role: 'admin' }).returning();
	await db.insert(people).values({ id: 'p', externalId: '1', type: 'staff', firstName: 'A', lastName: 'B', customFields: { Homeroom: '112', Bus: '4' } });
});

describe('custom fields', () => {
	it('adds, refuses duplicates and built-in names', async () => {
		await addField(db, admin, 'Homeroom');
		await expect(addField(db, admin, 'homeroom')).rejects.toBeInstanceOf(FieldError);
		await expect(addField(db, admin, 'Grade')).rejects.toThrow('built-in');
		expect(await ensureFields(db, ['HOMEROOM', 'Locker', 'Locker'])).toEqual(['Locker']);
		expect((await listFields(db)).map((f) => f.name)).toEqual(['Homeroom', 'Locker']);
	});
	it('renames and deletes values on everyone', async () => {
		const id = await addField(db, admin, 'Homeroom');
		await renameField(db, admin, id, 'Advisory');
		let [p] = await db.select().from(people).where(eq(people.id, 'p'));
		expect(p.customFields).toEqual({ Advisory: '112', Bus: '4' });
		expect(await fieldUsage(db)).toEqual({ advisory: 1, bus: 1 });
		await deleteField(db, admin, id);
		[p] = await db.select().from(people).where(eq(people.id, 'p'));
		expect(p.customFields).toEqual({ Bus: '4' });
	});
});

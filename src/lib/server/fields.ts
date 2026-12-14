import { asc, eq, sql } from 'drizzle-orm';
import type { AppDatabase } from './db/index.ts';
import { customFields, people, type User } from './db/schema.ts';
import { audit } from './audit.ts';

export type FieldDef = { id: string; name: string; showInList: boolean };
export class FieldError extends Error {}

export const MAX_FIELD_NAME = 40;
const RESERVED = ['id', 'first name', 'last name', 'name', 'type', 'building', 'grade', 'title', 'school year'];

export function cleanFieldName(raw: unknown): string {
	const name = String(raw ?? '').replace(/\s+/g, ' ').trim();
	if (!name) throw new FieldError('Give the field a name.');
	if (name.length > MAX_FIELD_NAME) throw new FieldError(`Keep field names under ${MAX_FIELD_NAME} characters.`);
	if (RESERVED.includes(name.toLowerCase())) throw new FieldError(`“${name}” is already a built-in field.`);
	return name;
}

export async function listFields(db: AppDatabase): Promise<FieldDef[]> {
	return db
		.select({ id: customFields.id, name: customFields.name, showInList: customFields.showInList })
		.from(customFields)
		.orderBy(asc(customFields.position), asc(customFields.createdAt));
}

async function exists(db: AppDatabase, name: string, exceptId?: string) {
	const rows = await db.select({ id: customFields.id }).from(customFields).where(sql`lower(${customFields.name}) = lower(${name})`);
	return rows.some((r) => r.id !== exceptId);
}

export async function addField(db: AppDatabase, user: User, rawName: unknown): Promise<string> {
	const name = cleanFieldName(rawName);
	if (await exists(db, name)) throw new FieldError(`There's already a field called “${name}”.`);
	const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${customFields.position}), 0)` }).from(customFields);
	const [row] = await db.insert(customFields).values({ name, position: max + 1 }).returning({ id: customFields.id });
	await audit(db, { userId: user.id, action: 'field_add', details: { name } });
	return row.id;
}

/** Adds any of `names` that aren't fields yet (used by imports). Returns the names added. */
export async function ensureFields(db: AppDatabase, names: string[]): Promise<string[]> {
	const have = new Set((await listFields(db)).map((f) => f.name.toLowerCase()));
	const added: string[] = [];
	let [{ max }] = await db.select({ max: sql<number>`coalesce(max(${customFields.position}), 0)` }).from(customFields);
	for (const n of names) {
		const name = n.replace(/\s+/g, ' ').trim().slice(0, MAX_FIELD_NAME);
		if (!name || have.has(name.toLowerCase())) continue;
		have.add(name.toLowerCase());
		await db.insert(customFields).values({ name, position: ++max });
		added.push(name);
	}
	return added;
}

/** Renames a field and moves every person's value to the new name. */
export async function renameField(db: AppDatabase, user: User, id: string, rawName: unknown): Promise<void> {
	const name = cleanFieldName(rawName);
	const [field] = await db.select().from(customFields).where(eq(customFields.id, id));
	if (!field) throw new FieldError('That field no longer exists.');
	if (field.name === name) return;
	if (await exists(db, name, id)) throw new FieldError(`There's already a field called “${name}”.`);
	const from = `$."${field.name.replace(/"/g, '\\"')}"`;
	const to = `$."${name.replace(/"/g, '\\"')}"`;
	await db.run(sql`update ${people} set custom_fields = json_remove(json_set(custom_fields, ${to}, json_extract(custom_fields, ${from})), ${from}) where json_extract(custom_fields, ${from}) is not null`);
	await db.update(customFields).set({ name }).where(eq(customFields.id, id));
	await audit(db, { userId: user.id, action: 'field_rename', details: { from: field.name, to: name } });
}

/** Deletes a field and removes its value from everyone. */
export async function deleteField(db: AppDatabase, user: User, id: string): Promise<void> {
	const [field] = await db.select().from(customFields).where(eq(customFields.id, id));
	if (!field) return;
	const path = `$."${field.name.replace(/"/g, '\\"')}"`;
	await db.run(sql`update ${people} set custom_fields = json_remove(custom_fields, ${path}) where json_extract(custom_fields, ${path}) is not null`);
	await db.delete(customFields).where(eq(customFields.id, id));
	await audit(db, { userId: user.id, action: 'field_delete', details: { name: field.name } });
}

export async function updateFieldOptions(db: AppDatabase, id: string, opts: { showInList?: boolean }) {
	if (opts.showInList !== undefined) await db.update(customFields).set({ showInList: opts.showInList }).where(eq(customFields.id, id));
}

/** Saves a new order (list of ids, first = top). */
export async function reorderFields(db: AppDatabase, ids: string[]) {
	for (const [i, id] of ids.entries()) await db.update(customFields).set({ position: i + 1 }).where(eq(customFields.id, id));
}

/** How many people have a value for each field. */
export async function fieldUsage(db: AppDatabase): Promise<Record<string, number>> {
	const rows = await db.all<{ k: string; n: number }>(sql`select lower(j.key) as k, count(*) as n from people, json_each(people.custom_fields) j group by lower(j.key)`);
	return Object.fromEntries(rows.map((r) => [r.k, Number(r.n)]));
}

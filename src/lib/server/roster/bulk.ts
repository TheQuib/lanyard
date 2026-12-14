import { and, inArray, sql, type SQL } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { AppDatabase } from '../db/index.ts';
import { people, type User } from '../db/schema.ts';
import type { Platform } from '../platform.ts';
import { audit } from '../audit.ts';
import { canEditBuilding } from '../guard.ts';
import { normalizeGrade } from './import.ts';
import { BuildingError, resolveBuilding } from '../buildings.ts';
import { parseFilters, searchPeople, type BuildingScope } from './search.ts';

export class BulkError extends Error {}

/** Up to this many people in one bulk change. */
export const BULK_MAX = 20_000;

export interface BulkChanges {
	building?: string | null;
	grade?: string | null;
	title?: string | null;
	type?: 'student' | 'staff';
	/** Field name → new value; '' clears it. */
	custom: Record<string, string>;
}

/**
 * Who a bulk action applies to: picked ids, or everyone matching the list's filters ("all").
 * Only people the user may edit are kept.
 */
export async function bulkTargets(db: AppDatabase, user: User, scope: BuildingScope, form: FormData): Promise<string[]> {
	let rows: { id: string; building: string | null }[];
	if (form.get('all') === '1') {
		const filters = parseFilters(new URLSearchParams(String(form.get('filters') ?? '')));
		rows = (await searchPeople(db, scope, { ...filters, page: 1 }, { limit: BULK_MAX + 1 })).rows;
	} else {
		const ids = form.getAll('id').map(String).filter(Boolean);
		if (ids.length > BULK_MAX) throw new BulkError(`Pick ${BULK_MAX.toLocaleString()} people or fewer.`);
		rows = [];
		for (let i = 0; i < ids.length; i += 500) {
			rows.push(...(await db.select({ id: people.id, building: people.building }).from(people).where(inArray(people.id, ids.slice(i, i + 500)))));
		}
	}
	if (rows.length > BULK_MAX) throw new BulkError(`That's over ${BULK_MAX.toLocaleString()} people. Narrow the list first.`);
	const ids = rows.filter((r) => canEditBuilding(user, r.building)).map((r) => r.id);
	if (!ids.length) throw new BulkError('Pick at least one person you can edit.');
	return ids;
}

/** Reads the bulk edit form: each field is only changed if its "change" box is ticked. */
export function readBulkChanges(form: FormData, user: User, fieldNames: string[]): BulkChanges {
	const on = new Set(form.getAll('change').map(String));
	const val = (k: string) => String(form.get(k) ?? '').replace(/\s+/g, ' ').trim();
	const changes: BulkChanges = { custom: {} };
	if (on.has('building')) {
		const b = val('building') || null;
		if (user.role === 'operator' && (!b || !user.buildings.includes(b))) throw new BulkError('Pick one of your buildings.');
		changes.building = b;
	}
	if (on.has('grade')) changes.grade = normalizeGrade(val('grade')) || null;
	if (on.has('title')) changes.title = val('title') || null;
	if (on.has('type')) {
		const t = val('type');
		if (t !== 'student' && t !== 'staff') throw new BulkError('Pick student or staff.');
		changes.type = t;
	}
	for (const name of fieldNames) if (on.has(`custom:${name}`)) changes.custom[name] = val(`custom:${name}`);
	return changes;
}

export function changedLabels(c: BulkChanges): string[] {
	const labels: string[] = [];
	if ('building' in c) labels.push('building');
	if ('grade' in c) labels.push('grade');
	if ('title' in c) labels.push('title');
	if ('type' in c) labels.push('type');
	labels.push(...Object.keys(c.custom));
	return labels;
}

const jsonPath = (name: string) => `$."${name.replace(/"/g, '\\"')}"`;

function chunks(ids: string[]) {
	const out: string[][] = [];
	for (let i = 0; i < ids.length; i += 500) out.push(ids.slice(i, i + 500));
	return out;
}

/** Applies the same changes to everyone in `ids`, all or nothing. */
export async function bulkEdit(p: Platform, user: User, ids: string[], c: BulkChanges): Promise<number> {
	const fields = changedLabels(c);
	if (!fields.length) throw new BulkError('Tick at least one field to change.');
	const set: Record<string, unknown> = { updatedAt: new Date() };
	if ('building' in c) {
		try {
			set.building = c.building = await resolveBuilding(p.db, c.building);
		} catch (err) {
			throw err instanceof BuildingError ? new BulkError(err.message) : err;
		}
	}
	if ('grade' in c) set.grade = c.grade;
	if ('title' in c) set.title = c.title;
	if ('type' in c) set.type = c.type;
	let custom: SQL = sql`${people.customFields}`;
	for (const [name, value] of Object.entries(c.custom)) {
		custom = value ? sql`json_set(${custom}, ${jsonPath(name)}, ${value})` : sql`json_remove(${custom}, ${jsonPath(name)})`;
	}
	if (Object.keys(c.custom).length) set.customFields = custom;
	const queries = chunks(ids).map((part) => p.db.update(people).set(set).where(inArray(people.id, part)));
	await p.batch(queries as unknown as BatchItem<'sqlite'>[]);
	await audit(p.db, { userId: user.id, action: 'people_bulk_edit', details: { count: ids.length, fields } });
	return ids.length;
}

export async function bulkSetActive(p: Platform, user: User, ids: string[], active: boolean): Promise<number> {
	const queries = chunks(ids).map((part) => p.db.update(people).set({ active, updatedAt: new Date() }).where(and(inArray(people.id, part))));
	await p.batch(queries as unknown as BatchItem<'sqlite'>[]);
	await audit(p.db, { userId: user.id, action: 'people_bulk_active', details: { count: ids.length, active } });
	return ids.length;
}

import { asc, eq, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { matchBuilding } from '#lib/buildings.ts';
import type { AppDatabase } from './db/index.ts';
import { buildings, importMappings, people, templates, users, type Building, type User } from './db/schema.ts';
import { audit } from './audit.ts';
import type { Platform } from './platform.ts';

export class BuildingError extends Error {}

/** Adds each person's building short name and abbreviation from the list, for badges. */
export async function withBuildingNames<T extends { building: string | null }>(db: AppDatabase, list: T[]): Promise<(T & { buildingShort: string | null; buildingAbbr: string | null })[]> {
	const byName = new Map((await listBuildings(db)).map((b) => [b.name.toLowerCase(), b]));
	return list.map((p) => {
		const b = p.building ? byName.get(p.building.toLowerCase()) : undefined;
		return { ...p, buildingShort: b?.shortName ?? null, buildingAbbr: b?.abbreviation ?? null };
	});
}

export async function listBuildings(db: AppDatabase): Promise<Building[]> {
	return db.select().from(buildings).orderBy(asc(sql`lower(${buildings.name})`));
}

/** Every building name, sorted. */
export async function knownBuildings(db: AppDatabase): Promise<string[]> {
	return (await listBuildings(db)).map((b) => b.name);
}

/** People per building name (lower-cased), active or not. */
export async function buildingUsage(db: AppDatabase): Promise<Record<string, number>> {
	const rows = await db.all<{ b: string; n: number }>(sql`select lower(building) as b, count(*) as n from people where building is not null group by lower(building)`);
	return Object.fromEntries(rows.map((r) => [r.b, Number(r.n)]));
}

/**
 * Turns what someone typed or a file says into a building name on the list.
 * Blank means no building. Throws for anything not on the list.
 */
export async function resolveBuilding(db: AppDatabase, raw: string | null | undefined): Promise<string | null> {
	const v = (raw ?? '').replace(/\s+/g, ' ').trim();
	if (!v) return null;
	const hit = matchBuilding(await listBuildings(db), v);
	if (!hit) throw new BuildingError(`“${v}” isn't a building. Pick one from the list, or add it under Admin → Buildings.`);
	return hit.name;
}

const MAX = { name: 80, shortName: 40, abbreviation: 12 };
const clean = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

interface BuildingInput {
	name: unknown;
	shortName?: unknown;
	abbreviation?: unknown;
}

/** Checks a building's names, and that none of them could be mistaken for another building's. */
function readInput(input: BuildingInput, others: Building[]) {
	const name = clean(input.name, MAX.name);
	const shortName = clean(input.shortName, MAX.shortName) || null;
	const abbreviation = clean(input.abbreviation, MAX.abbreviation) || null;
	if (!name) throw new BuildingError('Give the building a name.');
	for (const v of [name, shortName, abbreviation]) {
		if (!v) continue;
		const clash = matchBuilding(others, v);
		if (clash) throw new BuildingError(`“${v}” is already used by ${clash.name}. Each name, short name and abbreviation has to be unique so imports match the right building.`);
	}
	return { name, shortName, abbreviation };
}

export async function addBuilding(db: AppDatabase, user: User, input: BuildingInput): Promise<string> {
	const values = readInput(input, await listBuildings(db));
	const [row] = await db.insert(buildings).values(values).returning({ id: buildings.id });
	await audit(db, { userId: user.id, action: 'building_add', target: row.id, details: { name: values.name } });
	return row.id;
}

/** Adds buildings by name (from an import). Skips names already on the list. */
export async function ensureBuildings(db: AppDatabase, user: User, names: string[]): Promise<string[]> {
	const added: string[] = [];
	for (const n of names) {
		const have = await listBuildings(db);
		if (matchBuilding(have, n)) continue;
		await addBuilding(db, user, { name: n });
		added.push(clean(n, MAX.name));
	}
	return added;
}

/** Saves a building's names. A rename follows through to people, operators, saved import choices and preview data. */
export async function updateBuilding(p: Platform, user: User, id: string, input: BuildingInput): Promise<void> {
	const all = await listBuildings(p.db);
	const current = all.find((b) => b.id === id);
	if (!current) throw new BuildingError('That building no longer exists.');
	const values = readInput(input, all.filter((b) => b.id !== id));
	const from = current.name;
	const to = values.name;
	const q: BatchItem<'sqlite'>[] = [p.db.update(buildings).set(values).where(eq(buildings.id, id)) as unknown as BatchItem<'sqlite'>];
	if (from !== to) {
		q.push(p.db.update(people).set({ building: to }).where(sql`lower(${people.building}) = lower(${from})`) as unknown as BatchItem<'sqlite'>);
		for (const u of await p.db.select({ id: users.id, buildings: users.buildings }).from(users)) {
			if (u.buildings.some((b) => b.toLowerCase() === from.toLowerCase())) {
				const next = [...new Set(u.buildings.map((b) => (b.toLowerCase() === from.toLowerCase() ? to : b)))];
				q.push(p.db.update(users).set({ buildings: next }).where(eq(users.id, u.id)) as unknown as BatchItem<'sqlite'>);
			}
		}
		for (const m of await p.db.select().from(importMappings)) {
			if (m.mapping.fixedBuilding?.toLowerCase() === from.toLowerCase()) {
				q.push(p.db.update(importMappings).set({ mapping: { ...m.mapping, fixedBuilding: to } }).where(eq(importMappings.id, m.id)) as unknown as BatchItem<'sqlite'>);
			}
		}
		for (const t of await p.db.select({ id: templates.id, sample: templates.sample }).from(templates)) {
			if (t.sample?.building?.toLowerCase() === from.toLowerCase()) {
				q.push(p.db.update(templates).set({ sample: { ...t.sample, building: to } }).where(eq(templates.id, t.id)) as unknown as BatchItem<'sqlite'>);
			}
		}
	}
	await p.batch(q);
	await audit(p.db, { userId: user.id, action: 'building_update', target: id, details: from !== to ? { from, to } : { name: to } });
}

/** Deletes a building nobody is in. Operators assigned to it lose it. */
export async function deleteBuilding(p: Platform, user: User, id: string): Promise<void> {
	const [b] = await p.db.select().from(buildings).where(eq(buildings.id, id));
	if (!b) return;
	const n = (await buildingUsage(p.db))[b.name.toLowerCase()] ?? 0;
	if (n) throw new BuildingError(`${b.name} still has ${n.toLocaleString()} ${n === 1 ? 'person' : 'people'}. Move them to another building first (People → select → Edit fields).`);
	const q: BatchItem<'sqlite'>[] = [p.db.delete(buildings).where(eq(buildings.id, id)) as unknown as BatchItem<'sqlite'>];
	for (const u of await p.db.select({ id: users.id, buildings: users.buildings }).from(users)) {
		const next = u.buildings.filter((x) => x.toLowerCase() !== b.name.toLowerCase());
		if (next.length !== u.buildings.length) q.push(p.db.update(users).set({ buildings: next }).where(eq(users.id, u.id)) as unknown as BatchItem<'sqlite'>);
	}
	await p.batch(q);
	await audit(p.db, { userId: user.id, action: 'building_delete', target: id, details: { name: b.name } });
}

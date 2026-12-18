import { eq, inArray } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { ImportMapping } from '#lib/roster/mapping.ts';
import { people, type User } from '../db/schema.ts';
import { ensureBuildings, listBuildings } from '../buildings.ts';
import { matchBuilding } from '#lib/buildings.ts';
import { ImportError } from './import.ts';
import type { Platform } from '../platform.ts';
import type { AppDatabase } from '../db/index.ts';
import { fieldMismatches, planImport, readImport as readCsv, type ExistingPerson, type FieldMismatch, type ImportPlan, type SkippedRow } from './import.ts';
import { ensureFields, listFields } from '../fields.ts';

/** Reads the file, filing extra columns under existing custom fields when the names match (ignoring case). */
async function readImport(db: AppDatabase, text: string, mapping: ImportMapping) {
	const result = readCsv(text, mapping);
	const names = new Map((await listFields(db)).map((f) => [f.name.toLowerCase(), f.name]));
	for (const r of result.records) {
		r.custom = Object.fromEntries(Object.entries(r.custom).map(([k, v]) => [names.get(k.toLowerCase()) ?? k.replace(/\s+/g, ' ').trim(), v]));
	}
	// Buildings: match by name, short name or abbreviation; anything else is reported, never quietly added.
	const list = await listBuildings(db);
	const unknown = new Map<string, number>();
	for (const r of result.records) {
		if (!r.building) continue;
		const hit = matchBuilding(list, r.building);
		if (hit) r.building = hit.name;
		else unknown.set(r.building, (unknown.get(r.building) ?? 0) + 1);
	}
	const unknownBuildings = [...unknown].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
	return { ...result, unknownBuildings };
}

/** Extra columns that will become new custom fields. */
export async function newFieldNames(db: AppDatabase, mapping: ImportMapping): Promise<string[]> {
	const have = new Set((await listFields(db)).map((f) => f.name.toLowerCase()));
	return Object.entries(mapping.columns).filter(([h, t]) => t === 'custom' && !have.has(h.trim().toLowerCase())).map(([h]) => h.trim());
}

const SAMPLE = 50;
const CHUNK = 500;

export interface ImportPreview {
	rows: number;
	add: { count: number; sample: { externalId: string; name: string; detail: string }[] };
	update: { count: number; sample: { externalId: string; name: string; fields: string[] }[] };
	deactivate: { count: number; sample: { externalId: string; name: string }[] };
	unchanged: number;
	skipped: { count: number; sample: SkippedRow[] };
	deactivateScope: ImportPlan['deactivateScope'];
	/** Extra columns that will be added as custom fields. */
	newFields: string[];
	/** Buildings in the file that aren't on the list, with how many rows name each. */
	unknownBuildings: { name: string; count: number }[];
	/** Columns filled in for a person type that doesn't normally use them. A warning, not a block. */
	mismatches: FieldMismatch[];
}

async function loadExisting(db: AppDatabase): Promise<ExistingPerson[]> {
	return db
		.select({
			id: people.id,
			externalId: people.externalId,
			type: people.type,
			firstName: people.firstName,
			lastName: people.lastName,
			building: people.building,
			grade: people.grade,
			title: people.title,
			customFields: people.customFields,
			active: people.active
		})
		.from(people);
}

export async function previewImport(
	db: AppDatabase,
	text: string,
	mapping: ImportMapping,
	full: boolean
): Promise<ImportPreview> {
	const { records, skipped, unknownBuildings } = await readImport(db, text, mapping);
	const plan = planImport(records, await loadExisting(db), { full });
	return {
		unknownBuildings,
		mismatches: fieldMismatches(records, mapping),
		newFields: await newFieldNames(db, mapping),
		rows: records.length + skipped.length,
		add: {
			count: plan.add.length,
			sample: plan.add.slice(0, SAMPLE).map((r) => ({
				externalId: r.externalId,
				name: `${r.firstName} ${r.lastName}`,
				detail: [r.type === 'student' ? 'Student' : 'Staff', r.building, r.grade ? `Grade ${r.grade}` : r.title]
					.filter(Boolean)
					.join(' · ')
			}))
		},
		update: {
			count: plan.update.length,
			sample: plan.update.slice(0, SAMPLE).map((u) => ({ externalId: u.externalId, name: u.name, fields: u.fields }))
		},
		deactivate: { count: plan.deactivate.length, sample: plan.deactivate.slice(0, SAMPLE) },
		unchanged: plan.unchanged,
		skipped: { count: skipped.length, sample: skipped.slice(0, 100) },
		deactivateScope: plan.deactivateScope
	};
}

export async function applyImport(
	platform: Platform,
	text: string,
	mapping: ImportMapping,
	full: boolean,
	options: { addBuildings?: boolean; user?: User } = {}
): Promise<{ added: number; updated: number; deactivated: number; skipped: number; buildingsAdded?: string[] }> {
	const { db } = platform;
	let { records, skipped, unknownBuildings } = await readImport(db, text, mapping);
	let buildingsAdded: string[] | undefined;
	if (unknownBuildings.length) {
		const names = unknownBuildings.map((b) => `“${b.name}”`).join(', ');
		if (!options.addBuildings || !options.user) {
			throw new ImportError(`This file has buildings that aren't on the list: ${names}. Fix the file, add them under Admin → Buildings, or tick “Add them as new buildings”.`);
		}
		buildingsAdded = await ensureBuildings(db, options.user, unknownBuildings.map((b) => b.name));
		({ records, skipped } = await readImport(db, text, mapping));
	}
	const plan = planImport(records, await loadExisting(db), { full });
	const now = new Date();
	const queries: BatchItem<'sqlite'>[] = [];

	for (let i = 0; i < plan.add.length; i += CHUNK) {
		queries.push(
			db.insert(people).values(
				plan.add.slice(i, i + CHUNK).map((r) => ({
					externalId: r.externalId,
					type: r.type,
					firstName: r.firstName,
					lastName: r.lastName,
					building: r.building ?? null,
					grade: r.grade ?? null,
					title: r.title ?? null,
					customFields: Object.fromEntries(Object.entries(r.custom).filter(([, v]) => v !== '')),
					updatedAt: now
				}))
			) as unknown as BatchItem<'sqlite'>
		);
	}
	for (const u of plan.update) {
		queries.push(db.update(people).set({ ...u.set, updatedAt: now }).where(eq(people.id, u.id)) as unknown as BatchItem<'sqlite'>);
	}
	const ids = plan.deactivate.map((d) => d.id);
	for (let i = 0; i < ids.length; i += CHUNK) {
		queries.push(
			db
				.update(people)
				.set({ active: false, updatedAt: now })
				.where(inArray(people.id, ids.slice(i, i + CHUNK))) as unknown as BatchItem<'sqlite'>
		);
	}

	await ensureFields(db, Object.entries(mapping.columns).filter(([, t]) => t === 'custom').map(([h]) => h));
	await platform.batch(queries);
	return { added: plan.add.length, updated: plan.update.length, deactivated: ids.length, skipped: skipped.length, ...(buildingsAdded?.length ? { buildingsAdded } : {}) };
}

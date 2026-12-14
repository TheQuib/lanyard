import { eq, inArray } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { ImportMapping } from '#lib/roster/mapping.ts';
import { people } from '../db/schema.ts';
import type { Platform } from '../platform.ts';
import type { AppDatabase } from '../db/index.ts';
import { planImport, readImport, type ExistingPerson, type ImportPlan, type SkippedRow } from './import.ts';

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
	const { records, skipped } = readImport(text, mapping);
	const plan = planImport(records, await loadExisting(db), { full });
	return {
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
	full: boolean
): Promise<{ added: number; updated: number; deactivated: number; skipped: number }> {
	const { db } = platform;
	const { records, skipped } = readImport(text, mapping);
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

	await platform.batch(queries);
	return { added: plan.add.length, updated: plan.update.length, deactivated: ids.length, skipped: skipped.length };
}

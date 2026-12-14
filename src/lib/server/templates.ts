import { error } from '@sveltejs/kit';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { defaultTemplates } from '#lib/badge/defaults.ts';
import type { BadgeTemplate } from '#lib/badge/types.ts';
import { parseTemplate, TemplateError } from '#lib/badge/validate.ts';
import { parsePreviewPerson } from '#lib/badge/data.ts';
import type { AppDatabase } from './db/index.ts';
import { printJobs, templates, type User } from './db/schema.ts';
import { audit } from './audit.ts';
import type { Platform } from './platform.ts';

export type PersonType = 'student' | 'staff';
export type TemplateRow = typeof templates.$inferSelect;

export const toBadgeTemplate = (row: TemplateRow): BadgeTemplate => ({ orientation: row.orientation, front: row.front, back: row.back });

/** Adds the starting student and staff templates if a type has none. Safe to call on every start. */
export async function seedTemplates(db: AppDatabase): Promise<void> {
	const existing = await db.select({ personType: templates.personType }).from(templates);
	const have = new Set(existing.map((r) => r.personType));
	const missing = defaultTemplates().filter((d) => !have.has(d.personType));
	for (const d of missing) {
		await db.insert(templates).values({ name: d.name, personType: d.personType, orientation: d.template.orientation, front: d.template.front, back: d.template.back, isDefault: true });
	}
}

export async function listTemplates(db: AppDatabase) {
	return db.select().from(templates).orderBy(asc(templates.personType), asc(templates.name));
}

export async function getTemplate(db: AppDatabase, id: string): Promise<TemplateRow> {
	const [row] = await db.select().from(templates).where(eq(templates.id, id));
	if (!row) error(404, "That template doesn't exist.");
	return row;
}

/** The template badges for each person type print with. */
export async function defaultTemplatesByType(db: AppDatabase): Promise<Record<PersonType, TemplateRow>> {
	let rows = await db.select().from(templates).where(eq(templates.isDefault, true));
	if (rows.length < 2) {
		await seedTemplates(db);
		rows = await db.select().from(templates).where(eq(templates.isDefault, true));
	}
	const out = {} as Record<PersonType, TemplateRow>;
	for (const r of rows) out[r.personType] ??= r;
	// A type whose default was lost falls back to any template of that type.
	for (const type of ['student', 'staff'] as const) {
		if (!out[type]) {
			const [any] = await db.select().from(templates).where(eq(templates.personType, type)).limit(1);
			if (any) out[type] = any;
		}
	}
	return out;
}

export async function saveTemplate(
	p: Platform,
	user: User,
	id: string,
	input: { name: unknown; template: unknown; personType?: unknown; sample?: unknown }
) {
	const row = await getTemplate(p.db, id);
	const t = parseTemplate(input.template);
	const name = typeof input.name === 'string' && input.name.trim() ? input.name.trim().slice(0, 80) : row.name;
	const personType: PersonType = input.personType === 'staff' || input.personType === 'student' ? input.personType : row.personType;
	if (personType !== row.personType && row.isDefault) {
		throw new TemplateError(`This is the default for ${row.personType === 'student' ? 'students' : 'staff'}. Make another template their default before switching it.`);
	}
	const sample = input.sample === undefined ? row.sample : parsePreviewPerson(input.sample);
	await p.db
		.update(templates)
		.set({ name, personType, sample, orientation: t.orientation, front: t.front, back: t.back, updatedBy: user.id, updatedAt: new Date() })
		.where(eq(templates.id, id));
	await audit(p.db, { userId: user.id, action: 'template_save', target: id, details: { name, ...(personType !== row.personType ? { personType } : {}) } });
	return { name, personType, template: t };
}

/** Copies a template (design, type and preview data), never as the default. */
export async function duplicateTemplate(p: Platform, user: User, id: string): Promise<string> {
	const src = await getTemplate(p.db, id);
	const [row] = await p.db
		.insert(templates)
		.values({ name: `Copy of ${src.name}`.slice(0, 80), personType: src.personType, orientation: src.orientation, front: src.front, back: src.back, sample: src.sample, updatedBy: user.id })
		.returning({ id: templates.id });
	await audit(p.db, { userId: user.id, action: 'template_create', target: row.id, details: { name: `Copy of ${src.name}`, copyFrom: id } });
	return row.id;
}

/** Starts a template. `copyFrom` is a template id, or 'blank' (the default) for an empty badge. */
export async function createTemplate(p: Platform, user: User, input: { name?: string; personType?: PersonType; copyFrom?: string | null } = {}) {
	input = { name: 'Untitled template', personType: 'student', ...input };
	const blank: Pick<TemplateRow, 'orientation' | 'front' | 'back'> = { orientation: 'portrait', front: { background: '#ffffff', elements: [] }, back: null };
	const source = !input.copyFrom || input.copyFrom === 'blank' ? blank : await getTemplate(p.db, input.copyFrom);
	const [row] = await p.db
		.insert(templates)
		.values({ name: input.name!.trim().slice(0, 80) || 'Untitled template', personType: input.personType!, orientation: source.orientation, front: source.front, back: source.back, updatedBy: user.id })
		.returning({ id: templates.id });
	await audit(p.db, { userId: user.id, action: 'template_create', target: row.id, details: { name: input.name, copyFrom: input.copyFrom ?? null } });
	return row.id;
}

export async function setDefaultTemplate(p: Platform, user: User, id: string) {
	const row = await getTemplate(p.db, id);
	await p.batch([
		p.db.update(templates).set({ isDefault: false }).where(and(eq(templates.personType, row.personType), eq(templates.isDefault, true))),
		p.db.update(templates).set({ isDefault: true }).where(eq(templates.id, id))
	]);
	await audit(p.db, { userId: user.id, action: 'template_default', target: id, details: { name: row.name, personType: row.personType } });
}

/** Deletes a template nobody has printed with. Printed templates stay for the print log. */
export async function deleteTemplate(p: Platform, user: User, id: string): Promise<string | null> {
	const row = await getTemplate(p.db, id);
	if (row.isDefault) return `${row.name} is in use. Make another template the default first.`;
	const [{ count }] = await p.db.select({ count: sql<number>`count(*)` }).from(printJobs).where(eq(printJobs.templateId, id));
	if (count > 0) return `${row.name} has printed badges, so it's kept for the print log.`;
	await p.db.delete(templates).where(eq(templates.id, id));
	await audit(p.db, { userId: user.id, action: 'template_delete', target: id, details: { name: row.name } });
	return null;
}

/** Templates by id, for printing with a chosen template. */
export async function templatesById(db: AppDatabase, ids: string[]) {
	if (!ids.length) return new Map<string, TemplateRow>();
	const rows = await db.select().from(templates).where(inArray(templates.id, ids));
	return new Map(rows.map((r) => [r.id, r]));
}

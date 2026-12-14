import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { openSqlite } from './db/sqlite.ts';
import { people, printJobs, templates, users, type User } from './db/schema.ts';
import type { Platform } from './platform.ts';
import { createTemplate, defaultTemplatesByType, deleteTemplate, saveTemplate, seedTemplates, setDefaultTemplate } from './templates.ts';
import { TemplateError } from '#lib/badge/validate.ts';

let p: Platform;
let admin: User;

beforeEach(async () => {
	const h = openSqlite(':memory:', 'drizzle');
	p = { db: h.db, batch: h.batch, photos: null as never };
	[admin] = await h.db.insert(users).values({ entraOid: 'o', name: 'Admin', role: 'admin' }).returning();
	await seedTemplates(h.db);
});

describe('templates', () => {
	it('seeds one default per type, once', async () => {
		await seedTemplates(p.db);
		const rows = await p.db.select().from(templates);
		expect(rows.map((r) => [r.personType, r.isDefault])).toEqual([['student', true], ['staff', true]]);
	});

	it('saves validated changes', async () => {
		const { student } = await defaultTemplatesByType(p.db);
		await saveTemplate(p, admin, student.id, { name: ' Student 2027 ', template: { orientation: 'landscape', front: { elements: [] }, back: null } });
		const [row] = await p.db.select().from(templates).where(eq(templates.id, student.id));
		expect(row).toMatchObject({ name: 'Student 2027', orientation: 'landscape', back: null, updatedBy: admin.id });
		await expect(saveTemplate(p, admin, student.id, { name: 'x', template: 'junk' })).rejects.toBeInstanceOf(TemplateError);
	});

	it('copies, switches the default and protects templates in use', async () => {
		const { student } = await defaultTemplatesByType(p.db);
		const copy = await createTemplate(p, admin, { name: 'Copy', personType: 'student', copyFrom: student.id });
		expect(await deleteTemplate(p, admin, student.id)).toMatch(/in use/);
		await setDefaultTemplate(p, admin, copy);
		expect((await defaultTemplatesByType(p.db)).student.id).toBe(copy);

		await p.db.insert(people).values({ id: 'a', externalId: '1', type: 'student', firstName: 'A', lastName: 'B' });
		await p.db.insert(printJobs).values({ personId: 'a', templateId: student.id, printedBy: admin.id, reason: 'new' });
		expect(await deleteTemplate(p, admin, student.id)).toMatch(/print log/);

		const spare = await createTemplate(p, admin, { name: 'Spare', personType: 'student' });
		const [blank] = await p.db.select().from(templates).where(eq(templates.id, spare));
		expect(blank).toMatchObject({ orientation: 'portrait', front: { elements: [] }, back: null, isDefault: false });
		expect(await deleteTemplate(p, admin, spare)).toBeNull();
	});
});

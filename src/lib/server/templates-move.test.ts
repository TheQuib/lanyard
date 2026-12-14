import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { openSqlite } from './db/sqlite.ts';
import { templates, users, type User } from './db/schema.ts';
import type { Platform } from './platform.ts';
import { createTemplate, duplicateTemplate, getTemplate, saveTemplate, seedTemplates } from './templates.ts';
import { TemplateError } from '#lib/badge/validate.ts';
import { parsePreviewPerson } from '#lib/badge/data.ts';

let p: Platform;
let admin: User;
beforeEach(async () => {
	const h = openSqlite(':memory:', 'drizzle');
	p = { db: h.db, batch: h.batch } as unknown as Platform;
	[admin] = await p.db.insert(users).values({ entraOid: 'o', name: 'Dana', role: 'admin' }).returning();
	await seedTemplates(p.db);
});

describe('template settings in the designer', () => {
	it('starts blank for students in one click', async () => {
		const t = await getTemplate(p.db, await createTemplate(p, admin));
		expect(t).toMatchObject({ name: 'Untitled template', personType: 'student', isDefault: false, back: null });
	});

	it('moves a template between students and staff, but not a default', async () => {
		const id = await createTemplate(p, admin);
		const t = await getTemplate(p.db, id);
		await saveTemplate(p, admin, id, { name: 'Staff 2027', template: { orientation: t.orientation, front: t.front, back: t.back }, personType: 'staff' });
		expect((await getTemplate(p.db, id)).personType).toBe('staff');

		const [def] = await p.db.select().from(templates).where(eq(templates.isDefault, true));
		const move = saveTemplate(p, admin, def.id, { name: def.name, template: { orientation: def.orientation, front: def.front, back: def.back }, personType: def.personType === 'student' ? 'staff' : 'student' });
		await expect(move).rejects.toBeInstanceOf(TemplateError);
	});

	it('saves preview data and copies it with the template', async () => {
		const id = await createTemplate(p, admin);
		const t = await getTemplate(p.db, id);
		await saveTemplate(p, admin, id, { name: t.name, template: { orientation: t.orientation, front: t.front, back: t.back }, sample: { firstName: ' Maximiliana ', lastName: 'Okonkwo-Bergström', externalId: '250001', grade: '9', customFields: { Homeroom: '214', '': 'x' } } });
		const copy = await getTemplate(p.db, await duplicateTemplate(p, admin, id));
		expect(copy.name).toBe('Copy of Untitled template');
		expect(copy.isDefault).toBe(false);
		expect(copy.sample).toEqual({ firstName: 'Maximiliana', lastName: 'Okonkwo-Bergström', externalId: '250001', grade: '9', title: null, building: null, customFields: { Homeroom: '214' } });
	});

	it('treats empty preview data as none', () => {
		expect(parsePreviewPerson({ firstName: '  ', customFields: {} })).toBeNull();
		expect(parsePreviewPerson('nope')).toBeNull();
	});
});

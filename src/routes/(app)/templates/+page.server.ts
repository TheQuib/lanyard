import { fail, redirect } from '@sveltejs/kit';
import { toBadgeData } from '#lib/badge/data.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { createTemplate, deleteTemplate, listTemplates, setDefaultTemplate, toBadgeTemplate } from '#lib/server/templates.ts';
import { samplePeople } from '#lib/server/template-samples.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	const { db } = getPlatform();
	const [rows, samples] = await Promise.all([listTemplates(db), samplePeople(db)]);
	return {
		templates: rows.map((r) => ({ id: r.id, name: r.name, personType: r.personType, isDefault: r.isDefault, updatedAt: r.updatedAt.getTime(), template: toBadgeTemplate(r) })),
		sample: { student: toBadgeData(samples.student[0].person), staff: toBadgeData(samples.staff[0].person) }
	};
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		const form = await request.formData();
		const personType = form.get('personType') === 'staff' ? 'staff' : 'student';
		const copyFrom = String(form.get('copyFrom') ?? 'blank') || 'blank';
		const name = String(form.get('name') ?? '').trim();
		if (!name) return fail(400, { error: 'Give the template a name.' });
		const id = await createTemplate(getPlatform(), user, { name, personType, copyFrom });
		redirect(303, `/templates/${id}`);
	},
	makeDefault: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		await setDefaultTemplate(getPlatform(), user, String((await request.formData()).get('id')));
		return { ok: 'Default changed' };
	},
	delete: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		const problem = await deleteTemplate(getPlatform(), user, String((await request.formData()).get('id')));
		if (problem) return fail(400, { error: problem });
		return { ok: 'Deleted' };
	}
};

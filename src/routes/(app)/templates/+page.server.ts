import { fail, redirect } from '@sveltejs/kit';
import { toBadgeData } from '#lib/badge/data.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { getOrganization } from '#lib/server/organization.ts';
import { createTemplate, duplicateTemplate, listTemplates, setDefaultTemplate, toBadgeTemplate } from '#lib/server/templates.ts';
import { samplePeople } from '#lib/server/template-samples.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	const { db } = getPlatform();
	const [rows, samples, org] = await Promise.all([listTemplates(db), samplePeople(db), getOrganization(db)]);
	return {
		templates: rows.map((r) => ({ id: r.id, name: r.name, personType: r.personType, isDefault: r.isDefault, updatedAt: r.updatedAt.getTime(), template: toBadgeTemplate(r) })),
		sample: { student: toBadgeData(samples.student[0].person, org), staff: toBadgeData(samples.staff[0].person, org) }
	};
};

export const actions: Actions = {
	create: async ({ locals }) => {
		const user = requireRole(locals, 'admin');
		redirect(303, `/templates/${await createTemplate(getPlatform(), user)}`);
	},
	duplicate: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		const id = await duplicateTemplate(getPlatform(), user, String((await request.formData()).get('id')));
		redirect(303, `/templates/${id}`);
	},
	makeDefault: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		await setDefaultTemplate(getPlatform(), user, String((await request.formData()).get('id')));
		return { ok: 'Default changed' };
	}
};

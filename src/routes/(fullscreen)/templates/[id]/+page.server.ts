import { listBuildings } from '#lib/server/buildings.ts';
import { fail, redirect } from '@sveltejs/kit';
import { toBadgeData } from '#lib/badge/data.ts';
import { TemplateError } from '#lib/badge/validate.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { getOrganization } from '#lib/server/organization.ts';
import { customFieldKeys } from '#lib/server/roster/search.ts';
import { samplePeople } from '#lib/server/template-samples.ts';
import { deleteTemplate, duplicateTemplate, getTemplate, saveTemplate, setDefaultTemplate, toBadgeTemplate } from '#lib/server/templates.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	requireRole(locals, 'admin');
	const { db } = getPlatform();
	const row = await getTemplate(db, params.id);
	const [samples, organization] = await Promise.all([samplePeople(db), getOrganization(db)]);
	return {
		id: row.id,
		name: row.name,
		personType: row.personType,
		isDefault: row.isDefault,
		template: toBadgeTemplate(row),
		sample: row.sample ?? null,
		samples: {
			student: samples.student.map((s) => ({ key: s.key, label: s.label, data: toBadgeData(s.person, organization) })),
			staff: samples.staff.map((s) => ({ key: s.key, label: s.label, data: toBadgeData(s.person, organization) }))
		},
		organization,
		customFields: await customFieldKeys(db),
		buildings: (await listBuildings(db)).map((b) => ({ name: b.name, shortName: b.shortName, abbreviation: b.abbreviation }))
	};
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const user = requireRole(locals, 'admin');
		const form = await request.formData();
		let body: unknown;
		try {
			body = JSON.parse(String(form.get('body') ?? ''));
		} catch {
			return fail(400, { error: "Couldn't read the template." });
		}
		const { name, template, personType, sample } = (body ?? {}) as { name?: unknown; template?: unknown; personType?: unknown; sample?: unknown };
		try {
			const saved = await saveTemplate(getPlatform(), user, params.id, { name, template, personType, sample: sample ?? null });
			return { saved: true, name: saved.name };
		} catch (err) {
			if (err instanceof TemplateError) return fail(400, { error: err.message });
			throw err;
		}
	},

	makeDefault: async ({ locals, params }) => {
		const user = requireRole(locals, 'admin');
		await setDefaultTemplate(getPlatform(), user, params.id);
		return { madeDefault: true };
	},

	duplicate: async ({ locals, params }) => {
		const user = requireRole(locals, 'admin');
		redirect(303, `/templates/${await duplicateTemplate(getPlatform(), user, params.id)}`);
	},

	delete: async ({ locals, params }) => {
		const user = requireRole(locals, 'admin');
		const problem = await deleteTemplate(getPlatform(), user, params.id);
		if (problem) return fail(400, { error: problem });
		redirect(303, '/templates');
	}
};

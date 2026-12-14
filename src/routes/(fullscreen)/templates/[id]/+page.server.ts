import { fail } from '@sveltejs/kit';
import { toBadgeData } from '#lib/badge/data.ts';
import { TemplateError } from '#lib/badge/validate.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { customFieldKeys } from '#lib/server/roster/search.ts';
import { samplePeople } from '#lib/server/template-samples.ts';
import { getTemplate, saveTemplate, toBadgeTemplate } from '#lib/server/templates.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	requireRole(locals, 'admin');
	const { db } = getPlatform();
	const row = await getTemplate(db, params.id);
	const samples = await samplePeople(db);
	return {
		id: row.id,
		name: row.name,
		personType: row.personType,
		isDefault: row.isDefault,
		template: toBadgeTemplate(row),
		samples: samples[row.personType].map((s) => ({ key: s.key, label: s.label, data: toBadgeData(s.person) })),
		customFields: await customFieldKeys(db)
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
		const { name, template } = (body ?? {}) as { name?: unknown; template?: unknown };
		try {
			const saved = await saveTemplate(getPlatform(), user, params.id, { name, template });
			return { saved: true, name: saved.name };
		} catch (err) {
			if (err instanceof TemplateError) return fail(400, { error: err.message });
			throw err;
		}
	}
};

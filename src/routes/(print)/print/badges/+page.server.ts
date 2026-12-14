import { error } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { loadPrintPeople } from '#lib/server/print.ts';
import { samplePeople } from '#lib/server/template-samples.ts';
import { defaultTemplatesByType, getTemplate, toBadgeTemplate } from '#lib/server/templates.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requireRole(locals, 'operator');
	const { db } = getPlatform();
	const templateId = url.searchParams.get('template');
	const ids = (url.searchParams.get('ids') ?? '').split(',').filter(Boolean);

	// A test print of one template (designer "Print test"): admins only.
	if (templateId) {
		if (user.role !== 'admin') error(403, 'Only admins can print template tests.');
		const row = await getTemplate(db, templateId);
		const people = ids.length ? await loadPrintPeople(db, user, ids) : (await samplePeople(db))[row.personType].slice(0, 1).map((s) => ({ ...s.person, id: s.key }));
		return { test: true, people: people.map((p) => ({ ...p, template: toBadgeTemplate(row), templateId: row.id })) };
	}

	const people = await loadPrintPeople(db, user, ids);
	const defaults = await defaultTemplatesByType(db);
	return {
		test: false,
		people: people.map((p) => ({ ...p, template: toBadgeTemplate(defaults[p.type]), templateId: defaults[p.type].id }))
	};
};

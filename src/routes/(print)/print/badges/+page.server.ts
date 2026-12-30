import { error } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { getOrganization } from '#lib/server/organization.ts';
import { loadPrintPeople, printedBefore } from '#lib/server/print.ts';
import { samplePeople } from '#lib/server/template-samples.ts';
import { defaultTemplatesByType, getTemplate, toBadgeTemplate } from '#lib/server/templates.ts';
import type { User } from '#lib/server/db/schema.ts';
import type { Actions, PageServerLoad } from './$types';

async function prepare(user: User, ids: string[]) {
	const { db } = getPlatform();
	const people = await loadPrintPeople(db, user, ids);
	const [defaults, before, organization] = await Promise.all([defaultTemplatesByType(db), printedBefore(db, people.map((p) => p.id)), getOrganization(db)]);
	return {
		test: false,
		organization,
		people: people.map((p) => ({ ...p, template: toBadgeTemplate(defaults[p.type]), templateId: defaults[p.type].id, printedBefore: before.has(p.id) }))
	};
}

export const load: PageServerLoad = async ({ locals, url, request }) => {
	const user = requireRole(locals, 'operator');
	// Batches arrive by POST (too many ids for a URL); the action below handles them.
	const { db } = getPlatform();
	if (request.method === 'POST') return { test: false, organization: await getOrganization(db), people: [] };
	const templateId = url.searchParams.get('template');
	const ids = (url.searchParams.get('ids') ?? '').split(',').filter(Boolean);

	// A test print of one template (designer "Print test"): admins only, never logged.
	if (templateId) {
		if (user.role !== 'admin') error(403, 'Only admins can print template tests.');
		const row = await getTemplate(db, templateId);
		// No one picked: the template's own preview data if it has some, else a sample person.
		const people = ids.length
			? await loadPrintPeople(db, user, ids)
			: row.sample
				? [{ ...row.sample, type: row.personType, photoId: null, id: 'preview' }]
				: (await samplePeople(db))[row.personType].slice(0, 1).map((s) => ({ ...s.person, id: s.key }));
		return { test: true, organization: await getOrganization(db), people: people.map((p) => ({ ...p, template: toBadgeTemplate(row), templateId: row.id, printedBefore: false })) };
	}
	return prepare(user, ids);
};

export const actions: Actions = {
	batch: async ({ request, locals }) => {
		const user = requireRole(locals, 'operator');
		const ids = (await request.formData()).getAll('id').map(String);
		return prepare(user, ids);
	}
};

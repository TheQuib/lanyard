import { error, fail, redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/audit.ts';
import { people } from '#lib/server/db/schema.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { knownBuildings } from '#lib/server/roster/buildings.ts';
import { customFieldKeys } from '#lib/server/roster/search.ts';
import { readPersonForm, type PersonFormValues } from '#lib/server/roster/person.ts';
import { ALL_BUILDINGS } from '#lib/buildings.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, parent }) => {
	const user = requireRole(locals, 'operator');
	if (user.role === 'operator' && user.buildings.length === 0) error(403, "You don't have any buildings yet. Ask a Lanyard admin.");
	const { building } = await parent();
	const values: PersonFormValues = {
		externalId: '',
		type: 'student',
		firstName: '',
		lastName: '',
		building: building && building !== ALL_BUILDINGS ? building : null,
		grade: null,
		title: null,
		active: true,
		custom: []
	};
	return {
		values,
		buildings: user.role === 'operator' ? user.buildings : await knownBuildings(getPlatform().db),
		buildingLocked: user.role === 'operator',
		fields: await customFieldKeys(getPlatform().db)
	};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const user = requireRole(locals, 'operator');
		const { db } = getPlatform();
		const { values, errors, input } = await readPersonForm(db, await request.formData(), user, null);
		if (!input) return fail(400, { values, errors });
		const [created] = await db.insert(people).values(input).returning({ id: people.id });
		await audit(db, { userId: user.id, action: 'person_create', target: created.id, details: { externalId: input.externalId } });
		redirect(303, `/people?q=${encodeURIComponent(input.externalId)}&id=${created.id}`);
	}
};

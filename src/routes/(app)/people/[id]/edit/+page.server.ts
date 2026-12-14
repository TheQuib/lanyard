import { error, fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { audit } from '#lib/server/audit.ts';
import { people } from '#lib/server/db/schema.ts';
import { canEditBuilding, requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { knownBuildings } from '#lib/server/roster/buildings.ts';
import { changedFields, getPerson, readPersonForm, toFormValues } from '#lib/server/roster/person.ts';
import type { Actions, PageServerLoad } from './$types';

async function loadEditable(locals: App.Locals, id: string) {
	const user = requireRole(locals, 'operator');
	const person = await getPerson(getPlatform().db, id);
	if (!person) error(404, 'Not found');
	if (!canEditBuilding(user, person.building)) error(403, "You can only edit people in your buildings.");
	return { user, person };
}

export const load: PageServerLoad = async ({ locals, params }) => {
	const { user, person } = await loadEditable(locals, params.id);
	return {
		name: `${person.firstName} ${person.lastName}`,
		values: toFormValues(person),
		buildings: user.role === 'operator' ? user.buildings : await knownBuildings(getPlatform().db),
		buildingLocked: user.role === 'operator'
	};
};

export const actions: Actions = {
	default: async ({ request, locals, params }) => {
		const { user, person } = await loadEditable(locals, params.id);
		const { db } = getPlatform();
		const { values, errors, input } = await readPersonForm(db, await request.formData(), user, person.id);
		if (!input) return fail(400, { values, errors });
		const fields = changedFields(person, input);
		if (fields.length) {
			await db.update(people).set({ ...input, updatedAt: new Date() }).where(eq(people.id, person.id));
			await audit(db, { userId: user.id, action: 'person_update', target: person.id, details: { fields } });
		}
		redirect(303, `/people?q=${encodeURIComponent(input.externalId)}&id=${person.id}${input.active ? '' : '&status=inactive'}`);
	}
};

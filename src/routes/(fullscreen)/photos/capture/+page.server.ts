import { error, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { people } from '#lib/server/db/schema.ts';
import { canEditBuilding, requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { toQueuePerson } from '#lib/server/photos/queue.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requireRole(locals, 'operator');
	const { db } = getPlatform();

	// One person, from the People page.
	const id = url.searchParams.get('id');
	if (id) {
		const [person] = await db.select().from(people).where(eq(people.id, id)).limit(1);
		if (!person) error(404, 'Not found');
		if (!canEditBuilding(user, person.building)) error(403, 'That person is not in your buildings.');
		return {
			title: `Photo for ${person.firstName} ${person.lastName}`,
			queue: [toQueuePerson(person)],
			single: true,
			back: `/people?q=${encodeURIComponent(person.externalId)}&id=${person.id}`
		};
	}

	// Photo day is the photographer's job now; this page is for one-off retakes from a person's page.
	redirect(303, '/people');
};

import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { people } from '#lib/server/db/schema.ts';
import { canEditBuilding, requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { loadQueue, toQueuePerson } from '#lib/server/photos/queue.ts';
import { buildingChoice, buildingScope } from '#lib/server/scope.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, cookies }) => {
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

	const { building } = await buildingChoice(db, user, cookies);
	const scope = buildingScope(user, building);
	const grade = url.searchParams.get('grade') || null;
	const typeParam = url.searchParams.get('type');
	const type = typeParam === 'student' || typeParam === 'staff' ? typeParam : null;
	const includeWithPhotos = url.searchParams.get('all') === '1';
	const queue = await loadQueue(db, scope, { grade, type, includeWithPhotos });

	const who = grade ? `Grade ${grade}` : type === 'staff' ? 'Staff' : type === 'student' ? 'Students' : 'Everyone';
	return {
		title: [`${who} photo day`, building].filter(Boolean).join(' · '),
		queue,
		single: false,
		back: '/photos'
	};
};

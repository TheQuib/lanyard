import { error } from '@sveltejs/kit';
import { inArray } from 'drizzle-orm';
import type { AppDatabase } from './db/index.ts';
import { people, type User } from './db/schema.ts';
import { canEditBuilding } from './guard.ts';
import type { BadgePerson } from '#lib/badge/data.ts';

export const MAX_BATCH = 500;

/** People to print, in the order asked. Throws if any are missing or outside the user's buildings. */
export async function loadPrintPeople(db: AppDatabase, user: User, ids: string[]): Promise<(BadgePerson & { id: string })[]> {
	const unique = [...new Set(ids.filter(Boolean))];
	if (unique.length === 0) error(400, 'No one was picked to print.');
	if (unique.length > MAX_BATCH) error(400, `Print at most ${MAX_BATCH} badges at a time.`);
	const rows = await db.select().from(people).where(inArray(people.id, unique));
	const byId = new Map(rows.map((r) => [r.id, r]));
	return unique.map((id) => {
		const p = byId.get(id);
		if (!p) error(404, 'Someone on this list no longer exists.');
		if (!canEditBuilding(user, p.building)) error(403, `You can't print badges for ${p.firstName} ${p.lastName}.`);
		return {
			id: p.id,
			externalId: p.externalId,
			type: p.type,
			firstName: p.firstName,
			lastName: p.lastName,
			building: p.building,
			grade: p.grade,
			title: p.title,
			customFields: p.customFields ?? {},
			photoId: p.photoId
		};
	});
}

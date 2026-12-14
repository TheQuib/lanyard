import { json } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { toQueuePerson } from '#lib/server/photos/queue.ts';
import { parseFilters, searchPeople } from '#lib/server/roster/search.ts';
import { buildingScope } from '#lib/server/scope.ts';
import { inArray } from 'drizzle-orm';
import { people } from '#lib/server/db/schema.ts';
import type { RequestHandler } from './$types';

/** "Find person" during capture: anyone the user may photograph, in any of their buildings. */
export const GET: RequestHandler = async ({ locals, url }) => {
	const user = requireRole(locals, 'operator');
	const q = (url.searchParams.get('q') ?? '').trim();
	if (!q) return json([]);
	const { db } = getPlatform();
	const { rows } = await searchPeople(db, buildingScope(user, null), parseFilters(new URLSearchParams({ q })));
	const ids = rows.slice(0, 10).map((r) => r.id);
	if (!ids.length) return json([]);
	const full = await db.select().from(people).where(inArray(people.id, ids));
	const byId = new Map(full.map((p) => [p.id, p]));
	return json(ids.map((id) => toQueuePerson(byId.get(id)!)));
};

import { error, json } from '@sveltejs/kit';
import { inArray, sql } from 'drizzle-orm';
import { people } from '#lib/server/db/schema.ts';
import { canEditBuilding, requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import type { RequestHandler } from './$types';

/** Bulk upload pre-check: which IDs match someone this user may change, and who already has a photo. */
export const POST: RequestHandler = async ({ locals, request }) => {
	const user = requireRole(locals, 'operator');
	const body = (await request.json().catch(() => null)) as { ids?: unknown } | null;
	if (!body || !Array.isArray(body.ids) || body.ids.length > 20_000) error(400, 'Bad request');
	const ids = [...new Set(body.ids.filter((x): x is string => typeof x === 'string').map((x) => x.toLowerCase()))];

	const { db } = getPlatform();
	const result: Record<string, { name: string; hasPhoto: boolean; allowed: boolean }> = {};
	for (let i = 0; i < ids.length; i += 500) {
		const rows = await db
			.select({ externalId: people.externalId, firstName: people.firstName, lastName: people.lastName, building: people.building, photoId: people.photoId })
			.from(people)
			.where(inArray(sql`lower(${people.externalId})`, ids.slice(i, i + 500)));
		for (const r of rows) {
			result[r.externalId.toLowerCase()] = {
				name: `${r.firstName} ${r.lastName}`,
				hasPhoto: r.photoId !== null,
				allowed: canEditBuilding(user, r.building)
			};
		}
	}
	return json(result);
};

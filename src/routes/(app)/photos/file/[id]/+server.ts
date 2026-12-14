import { error } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { people, photos } from '#lib/server/db/schema.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { photoKey } from '#lib/server/photos/service.ts';
import type { RequestHandler } from './$types';

/** Serves a photo. `?size=thumb` for the small version. Photos never change, so they cache forever. */
export const GET: RequestHandler = async ({ locals, params, url }) => {
	const user = requireRole(locals, 'viewer');
	const { db, photos: store } = getPlatform();
	const [row] = await db
		.select({ personId: photos.personId, building: people.building })
		.from(photos)
		.innerJoin(people, eq(people.id, photos.personId))
		.where(and(eq(photos.id, params.id)))
		.limit(1);
	if (!row) error(404, 'Not found');
	if (user.role === 'operator' && !(row.building && user.buildings.includes(row.building))) error(404, 'Not found');

	const obj = await store.get(photoKey(row.personId, params.id, url.searchParams.get('size') === 'thumb'));
	if (!obj) error(404, 'Not found');
	return new Response(obj.body, {
		headers: {
			'Content-Type': 'image/jpeg',
			'Content-Length': String(obj.size),
			'Cache-Control': 'private, max-age=31536000, immutable'
		}
	});
};

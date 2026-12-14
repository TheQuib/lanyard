import { count, eq } from 'drizzle-orm';
import { people } from '#lib/server/db/schema.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { requireRole } from '#lib/server/guard.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'viewer');
	const [{ total }] = await getPlatform()
		.db.select({ total: count() })
		.from(people)
		.where(eq(people.active, true));
	return { total };
};

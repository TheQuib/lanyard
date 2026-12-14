import { count } from 'drizzle-orm';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { people, photos, printJobs } from '#lib/server/db/schema.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	const { db } = getPlatform();
	const [[p], [ph], [pj]] = await Promise.all([
		db.select({ n: count() }).from(people),
		db.select({ n: count() }).from(photos),
		db.select({ n: count() }).from(printJobs)
	]);
	return { people: p.n, photos: ph.n, prints: pj.n };
};

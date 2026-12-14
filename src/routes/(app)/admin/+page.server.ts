import { desc } from 'drizzle-orm';
import { users } from '#lib/server/db/schema.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { requireRole } from '#lib/server/guard.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	const rows = await getPlatform().db.select().from(users).orderBy(desc(users.lastLogin));
	return {
		users: rows.map((u) => ({
			id: u.id,
			name: u.name,
			email: u.email,
			role: u.role,
			buildings: u.buildings,
			lastLogin: u.lastLogin?.toISOString() ?? null
		}))
	};
};

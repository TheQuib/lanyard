import { fail } from '@sveltejs/kit';
import { desc, eq } from 'drizzle-orm';
import { audit } from '#lib/server/audit.ts';
import { users } from '#lib/server/db/schema.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { knownBuildings } from '#lib/server/roster/buildings.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	const { db } = getPlatform();
	const [rows, buildings] = await Promise.all([db.select().from(users).orderBy(desc(users.lastLogin)), knownBuildings(db)]);
	return {
		buildings,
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

export const actions: Actions = {
	buildings: async ({ request, locals }) => {
		const admin = requireRole(locals, 'admin');
		const form = await request.formData();
		const userId = String(form.get('userId') ?? '');
		const picked = [...new Set(form.getAll('building').map(String).filter(Boolean))].sort();
		const { db } = getPlatform();
		const [target] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
		if (!target) return fail(404, { error: 'That user is gone. Reload the page.' });
		await db.update(users).set({ buildings: picked }).where(eq(users.id, userId));
		await audit(db, { userId: admin.id, action: 'user_buildings', target: userId, details: { buildings: picked } });
		return { saved: userId };
	}
};

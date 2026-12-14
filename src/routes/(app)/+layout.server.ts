import { asc, isNotNull, sql } from 'drizzle-orm';
import { people } from '#lib/server/db/schema.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { requireRole } from '#lib/server/guard.ts';
import { BUILDING_COOKIE, ALL_BUILDINGS } from '#lib/buildings.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
	const user = requireRole(locals, 'viewer');

	let buildings: string[];
	if (user.role === 'operator') {
		buildings = [...user.buildings].sort();
	} else {
		const rows = await getPlatform()
			.db.selectDistinct({ building: people.building })
			.from(people)
			.where(isNotNull(people.building))
			.orderBy(asc(sql`lower(${people.building})`));
		buildings = rows.map((r) => r.building!);
	}

	const options = user.role === 'operator' ? buildings : [...buildings, ALL_BUILDINGS];
	const saved = cookies.get(BUILDING_COOKIE);
	const building = saved && options.includes(saved) ? saved : (options[0] ?? null);

	return {
		user: { name: user.name, role: user.role },
		buildings: options,
		building
	};
};

import type { Cookies } from '@sveltejs/kit';
import { ALL_BUILDINGS, BUILDING_COOKIE } from '#lib/buildings.ts';
import type { AppDatabase } from './db/index.ts';
import type { User } from './db/schema.ts';
import { knownBuildings } from './roster/buildings.ts';
import type { BuildingScope } from './roster/search.ts';

/** Buildings offered in the sidebar picker and the one currently picked. */
export async function buildingChoice(db: AppDatabase, user: User, cookies: Cookies) {
	const names = user.role === 'operator' ? [...user.buildings].sort() : await knownBuildings(db);
	// All comes first, so it is the default until someone picks. For operators it means all of theirs.
	const options = user.role === 'operator' && names.length < 2 ? names : [ALL_BUILDINGS, ...names];
	const saved = cookies.get(BUILDING_COOKIE);
	const building = saved && options.includes(saved) ? saved : (options[0] ?? null);
	return { options, building };
}

/**
 * Which buildings a page should show, from the sidebar choice.
 * Operators never see past their assigned buildings.
 */
export function buildingScope(user: User, selected: string | null): BuildingScope {
	if (user.role === 'operator') {
		if (selected && user.buildings.includes(selected)) return [selected];
		return user.buildings;
	}
	if (!selected || selected === ALL_BUILDINGS) return null;
	return [selected];
}

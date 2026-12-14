import { ALL_BUILDINGS } from '#lib/buildings.ts';
import type { User } from './db/schema.ts';
import type { BuildingScope } from './roster/search.ts';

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

import { getPlatform } from '#lib/server/platform.ts';
import { getOrganization } from '#lib/server/organization.ts';
import { requireRole } from '#lib/server/guard.ts';
import { buildingChoice } from '#lib/server/scope.ts';
import type { LayoutServerLoad } from './$types';
import { readTheme, THEME_COOKIE } from '#lib/theme.ts';

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
	const user = requireRole(locals, 'viewer');
	const { db } = getPlatform();
	const [{ options, building }, organization] = await Promise.all([buildingChoice(db, user, cookies), getOrganization(db)]);
	return {
		user: { name: user.name, role: user.role },
		buildingOptions: options,
		building,
		organization,
		theme: readTheme(cookies.get(THEME_COOKIE))
	};
};

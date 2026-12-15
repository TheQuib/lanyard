import { getPlatform } from '#lib/server/platform.ts';
import { requireRole } from '#lib/server/guard.ts';
import { buildingChoice } from '#lib/server/scope.ts';
import type { LayoutServerLoad } from './$types';
import { readTheme, THEME_COOKIE } from '#lib/theme.ts';

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
	const user = requireRole(locals, 'viewer');
	const { options, building } = await buildingChoice(getPlatform().db, user, cookies);
	return {
		user: { name: user.name, role: user.role },
		buildings: options,
		building,
		theme: readTheme(cookies.get(THEME_COOKIE))
	};
};

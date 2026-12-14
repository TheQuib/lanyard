import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { photoNeedsByGrade } from '#lib/server/photos/queue.ts';
import { buildingScope } from '#lib/server/scope.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, parent }) => {
	const user = requireRole(locals, 'operator');
	const { building } = await parent();
	return {
		noBuildings: user.role === 'operator' && user.buildings.length === 0,
		needs: await photoNeedsByGrade(getPlatform().db, buildingScope(user, building))
	};
};

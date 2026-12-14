import { requireRole } from '#lib/server/guard.ts';
import { withBuildingNames } from '#lib/server/buildings.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { recentBatches, MAX_BATCH } from '#lib/server/print.ts';
import { parseFilters, scopeCounts, searchPeople } from '#lib/server/roster/search.ts';
import { buildingScope } from '#lib/server/scope.ts';
import { defaultTemplatesByType, toBadgeTemplate } from '#lib/server/templates.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, parent }) => {
	const user = requireRole(locals, 'operator');
	const { building } = await parent();
	const { db } = getPlatform();
	const scope = buildingScope(user, building);
	const filters = { ...parseFilters(url.searchParams), page: 1 };

	const [results, counts, batches, templates] = await Promise.all([
		searchPeople(db, scope, filters, { limit: MAX_BATCH }),
		scopeCounts(db, scope),
		recentBatches(db, scope),
		defaultTemplatesByType(db)
	]);
	return {
		filters,
		results: { ...results, rows: await withBuildingNames(db, results.rows) },
		counts,
		batches,
		maxBatch: MAX_BATCH,
		templates: { student: toBadgeTemplate(templates.student), staff: toBadgeTemplate(templates.staff) },
		noBuildings: user.role === 'operator' && user.buildings.length === 0
	};
};

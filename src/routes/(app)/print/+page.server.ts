import { requireRole } from '#lib/server/guard.ts';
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
	// With no filters the queue is everyone who has never had a badge.
	const params = new URLSearchParams(url.search);
	if (![...params.keys()].length) params.set('printed', 'no');
	const filters = { ...parseFilters(params), page: 1 };

	const [results, counts, batches, templates] = await Promise.all([
		searchPeople(db, scope, filters, { limit: MAX_BATCH }),
		scopeCounts(db, scope),
		recentBatches(db, scope),
		defaultTemplatesByType(db)
	]);
	return {
		filters,
		results,
		counts,
		batches,
		maxBatch: MAX_BATCH,
		templates: { student: toBadgeTemplate(templates.student), staff: toBadgeTemplate(templates.staff) },
		noBuildings: user.role === 'operator' && user.buildings.length === 0
	};
};

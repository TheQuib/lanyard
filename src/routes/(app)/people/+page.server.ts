import { requireRole, canEditBuilding } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { getPersonInScope, PAGE_SIZE, parseFilters, scopeCounts, searchPeople } from '#lib/server/roster/search.ts';
import { buildingScope } from '#lib/server/scope.ts';
import { defaultTemplatesByType, toBadgeTemplate } from '#lib/server/templates.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, parent }) => {
	const user = requireRole(locals, 'viewer');
	const { building } = await parent();
	const { db } = getPlatform();
	const scope = buildingScope(user, building);
	const filters = parseFilters(url.searchParams);

	const [results, counts] = await Promise.all([searchPeople(db, scope, filters), scopeCounts(db, scope)]);

	const selectedId = url.searchParams.get('id') ?? results.rows[0]?.id ?? null;
	const selected = selectedId ? await getPersonInScope(db, scope, selectedId) : null;

	const templates = selected ? await defaultTemplatesByType(db) : null;

	return {
		filters,
		pageSize: PAGE_SIZE,
		results,
		counts,
		noBuildings: user.role === 'operator' && user.buildings.length === 0,
		canImport: user.role === 'admin',
		canAdd: user.role === 'admin' || (user.role === 'operator' && user.buildings.length > 0),
		selected: selected && {
			person: {
				id: selected.person.id,
				externalId: selected.person.externalId,
				type: selected.person.type,
				firstName: selected.person.firstName,
				lastName: selected.person.lastName,
				building: selected.person.building,
				grade: selected.person.grade,
				title: selected.person.title,
				customFields: selected.person.customFields,
				photoId: selected.person.photoId,
				active: selected.person.active
			},
			lastPrint: selected.lastPrint && {
				printedAt: selected.lastPrint.printedAt.getTime(),
				reason: selected.lastPrint.reason
			},
			canEdit: canEditBuilding(user, selected.person.building),
			template: toBadgeTemplate(templates![selected.person.type])
		}
	};
};

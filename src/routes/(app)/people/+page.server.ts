import { requireRole, canEditBuilding } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { getPersonInScope, PAGE_SIZE, parseFilters, scopeCounts, searchPeople } from '#lib/server/roster/search.ts';
import { buildingChoice, buildingScope } from '#lib/server/scope.ts';
import { defaultTemplatesByType, toBadgeTemplate } from '#lib/server/templates.ts';
import { fail } from '@sveltejs/kit';
import { listFields } from '#lib/server/fields.ts';
import { BulkError, bulkEdit, bulkSetActive, bulkTargets, readBulkChanges } from '#lib/server/roster/bulk.ts';
import { knownBuildings } from '#lib/server/roster/buildings.ts';
import { withBuildingNames } from '#lib/server/buildings.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, parent }) => {
	const user = requireRole(locals, 'viewer');
	const { building } = await parent();
	const { db } = getPlatform();
	const scope = buildingScope(user, building);
	const filters = parseFilters(url.searchParams);

	const [results, counts, fields] = await Promise.all([searchPeople(db, scope, filters), scopeCounts(db, scope), listFields(db)]);

	const selectedId = url.searchParams.get('id') ?? results.rows[0]?.id ?? null;
	const selected = selectedId ? await getPersonInScope(db, scope, selectedId) : null;

	const templates = selected ? await defaultTemplatesByType(db) : null;

	return {
		filters,
		fields,
		canBulk: user.role === 'admin' || (user.role === 'operator' && user.buildings.length > 0),
		buildings: user.role === 'operator' ? user.buildings : await knownBuildings(db),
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
				active: selected.person.active,
				...(({ buildingShort, buildingAbbr }) => ({ buildingShort, buildingAbbr }))((await withBuildingNames(db, [selected.person]))[0])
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

async function bulk(locals: App.Locals, request: Request, cookies: import('@sveltejs/kit').Cookies, run: (ids: string[], form: FormData, user: ReturnType<typeof requireRole>) => Promise<string>) {
	const user = requireRole(locals, 'operator');
	const form = await request.formData();
	const platform = getPlatform();
	try {
		const scope = buildingScope(user, (await buildingChoice(platform.db, user, cookies)).building);
		const ids = await bulkTargets(platform.db, user, scope, form);
		return { bulkDone: await run(ids, form, user) };
	} catch (err) {
		if (err instanceof BulkError) return fail(400, { bulkError: err.message });
		throw err;
	}
}

const people = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'person' : 'people'}`;

export const actions: Actions = {
	bulkEdit: ({ locals, request, cookies }) =>
		bulk(locals, request, cookies, async (ids, form, user) => {
			const platform = getPlatform();
			const names = (await listFields(platform.db)).map((f) => f.name);
			const n = await bulkEdit(platform, user, ids, readBulkChanges(form, user, names));
			return `Updated ${people(n)}.`;
		}),
	bulkActive: ({ locals, request, cookies }) =>
		bulk(locals, request, cookies, async (ids, form, user) => {
			const active = form.get('active') === '1';
			const n = await bulkSetActive(getPlatform(), user, ids, active);
			return `Marked ${people(n)} ${active ? 'active' : 'inactive'}.`;
		})
};

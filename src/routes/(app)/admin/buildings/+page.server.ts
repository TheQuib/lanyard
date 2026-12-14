import { fail } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { addBuilding, BuildingError, buildingUsage, deleteBuilding, listBuildings, updateBuilding } from '#lib/server/buildings.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	const { db } = getPlatform();
	const [list, usage] = await Promise.all([listBuildings(db), buildingUsage(db)]);
	return { buildings: list.map((b) => ({ id: b.id, name: b.name, shortName: b.shortName, abbreviation: b.abbreviation, people: usage[b.name.toLowerCase()] ?? 0 })) };
};

const names = (form: FormData) => ({ name: form.get('name'), shortName: form.get('shortName'), abbreviation: form.get('abbreviation') });

const run = async (fn: () => Promise<unknown>, ok: string, id?: string) => {
	try {
		await fn();
		return { ok };
	} catch (err) {
		if (err instanceof BuildingError) return fail(400, { error: err.message, id });
		throw err;
	}
};

export const actions: Actions = {
	add: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		const form = await request.formData();
		return run(() => addBuilding(getPlatform().db, user, names(form)), 'Building added');
	},
	update: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		const form = await request.formData();
		const id = String(form.get('id'));
		return run(() => updateBuilding(getPlatform(), user, id, names(form)), 'Saved', id);
	},
	remove: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		const id = String((await request.formData()).get('id'));
		return run(() => deleteBuilding(getPlatform(), user, id), 'Building deleted', id);
	}
};

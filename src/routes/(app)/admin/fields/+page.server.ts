import { fail } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { addField, deleteField, FieldError, fieldUsage, listFields, renameField, reorderFields, updateFieldOptions } from '#lib/server/fields.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	const { db } = getPlatform();
	const [fields, usage] = await Promise.all([listFields(db), fieldUsage(db)]);
	return { fields: fields.map((f) => ({ ...f, used: usage[f.name.toLowerCase()] ?? 0 })) };
};

const run = async (fn: () => Promise<unknown>, ok: string) => {
	try {
		await fn();
		return { ok };
	} catch (err) {
		if (err instanceof FieldError) return fail(400, { error: err.message });
		throw err;
	}
};

export const actions: Actions = {
	add: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		const name = (await request.formData()).get('name');
		return run(() => addField(getPlatform().db, user, name), 'Field added');
	},
	rename: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		const form = await request.formData();
		return run(() => renameField(getPlatform().db, user, String(form.get('id')), form.get('name')), 'Renamed');
	},
	remove: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		const id = String((await request.formData()).get('id'));
		return run(() => deleteField(getPlatform().db, user, id), 'Field deleted');
	},
	toggleList: async ({ request, locals }) => {
		requireRole(locals, 'admin');
		const form = await request.formData();
		return run(() => updateFieldOptions(getPlatform().db, String(form.get('id')), { showInList: form.get('show') === 'on' }), 'Saved');
	},
	reorder: async ({ request, locals }) => {
		requireRole(locals, 'admin');
		const ids = (await request.formData()).getAll('id').map(String);
		return run(() => reorderFields(getPlatform().db, ids), 'Order saved');
	}
};

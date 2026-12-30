import { fail } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guard.ts';
import { OrganizationError, organizationForm, saveOrganization } from '#lib/server/organization.ts';
import { getPlatform } from '#lib/server/platform.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	return { names: await organizationForm(getPlatform().db) };
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		const form = await request.formData();
		try {
			await saveOrganization(getPlatform().db, user, { name: form.get('name'), shortName: form.get('shortName') });
			return { ok: 'Saved' };
		} catch (err) {
			if (err instanceof OrganizationError) return fail(400, { error: err.message });
			throw err;
		}
	}
};

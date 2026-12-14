import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { loadPrintPeople } from '#lib/server/print.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requireRole(locals, 'operator');
	const ids = (url.searchParams.get('ids') ?? '').split(',');
	return { people: await loadPrintPeople(getPlatform().db, user, ids) };
};

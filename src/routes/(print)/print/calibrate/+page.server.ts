import { requireRole } from '#lib/server/guard.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'operator');
	return { orientation: url.searchParams.get('orientation') === 'landscape' ? ('landscape' as const) : ('portrait' as const) };
};

import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** Photos are imported from the photographer's files now (see /import). */
export const load: PageServerLoad = () => redirect(308, '/import');

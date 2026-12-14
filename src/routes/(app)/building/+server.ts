import { redirect } from '@sveltejs/kit';
import { BUILDING_COOKIE } from '#lib/buildings.ts';
import type { RequestHandler } from './$types';

/** Remembers the building picked in the sidebar. The layout checks it against what the user may see. */
export const POST: RequestHandler = async ({ request, cookies, url }) => {
	const form = await request.formData();
	const building = String(form.get('building') ?? '');
	cookies.set(BUILDING_COOKIE, building, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: 60 * 60 * 24 * 365
	});
	const back = url.searchParams.get('back') ?? '/people';
	redirect(303, back.startsWith('/') && !back.startsWith('//') ? back : '/people');
};

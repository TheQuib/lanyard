import { redirect } from '@sveltejs/kit';
import { invalidateSession, SESSION_COOKIE } from '#lib/server/auth/session.ts';
import { audit } from '#lib/server/audit.ts';
import { getPlatform } from '#lib/server/platform.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ cookies, locals }) => {
	const { db } = getPlatform();
	if (locals.session) {
		await invalidateSession(db, locals.session.id);
		await audit(db, { userId: locals.session.userId, action: 'sign_out' });
	}
	cookies.delete(SESSION_COOKIE, { path: '/' });
	redirect(303, '/signin?signed-out');
};

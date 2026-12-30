import { error, redirect } from '@sveltejs/kit';
import { dev } from '$app/env';
import { ROLES, type Role } from '#lib/roles.ts';
import { safeNext, setSessionCookie } from '#lib/server/auth/cookies.ts';
import { createSession } from '#lib/server/auth/session.ts';
import { upsertUserOnSignIn } from '#lib/server/auth/users.ts';
import { audit } from '#lib/server/audit.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { getOrganization } from '#lib/server/organization.ts';
import { entraConfig, sessionSecret } from '#lib/server/settings.ts';
import type { Actions, PageServerLoad } from './$types';

const devSignInAllowed = () => dev && !entraConfig();

const ERRORS: Record<string, string> = {
	'no-access': "Your account doesn't have access. Ask a Lanyard admin to add you.",
	expired: 'Sign-in timed out. Try again.',
	cancelled: 'Sign-in was cancelled.',
	failed: "Sign-in didn't work. Try again."
};

export const load: PageServerLoad = async ({ locals, url }) => {
	const next = safeNext(url.searchParams.get('next'));
	if (locals.user) redirect(303, next);
	const code = url.searchParams.get('error');
	return {
		organization: (await getOrganization(getPlatform().db)).name,
		next,
		error: code ? (ERRORS[code] ?? ERRORS.failed) : null,
		signedOut: url.searchParams.has('signed-out'),
		devSignIn: devSignInAllowed()
	};
};

export const actions: Actions = {
	/** Development only: sign in without Entra as a chosen role. */
	dev: async ({ request, cookies, url }) => {
		if (!devSignInAllowed()) error(404, 'Not found');
		const form = await request.formData();
		const role = String(form.get('role')) as Role;
		if (!ROLES.includes(role)) error(400, 'Pick a role.');

		const { db } = getPlatform();
		const user = await upsertUserOnSignIn(
			db,
			{ oid: `dev-${role}`, name: `Dev ${role[0].toUpperCase()}${role.slice(1)}`, email: null },
			role
		);
		const { token, session } = await createSession(db, sessionSecret(), user.id);
		setSessionCookie(cookies, token, session.expiresAt);
		await audit(db, { userId: user.id, action: 'sign_in', details: { role, dev: true } });
		redirect(303, safeNext(url.searchParams.get('next')));
	}
};

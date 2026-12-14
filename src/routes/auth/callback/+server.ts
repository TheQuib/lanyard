import { redirect } from '@sveltejs/kit';
import {
	createEntraClient,
	fetchRoleGroupMembership,
	identityFromTokens
} from '#lib/server/auth/entra.ts';
import { safeNext, setSessionCookie } from '#lib/server/auth/cookies.ts';
import { resolveRole } from '#lib/server/auth/roles.ts';
import { createSession } from '#lib/server/auth/session.ts';
import { upsertUserOnSignIn } from '#lib/server/auth/users.ts';
import { audit } from '#lib/server/audit.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { entraConfig, sessionSecret } from '#lib/server/settings.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ cookies, url }) => {
	const config = entraConfig();
	if (!config) redirect(303, '/signin');

	const state = url.searchParams.get('state');
	const code = url.searchParams.get('code');
	const storedState = cookies.get('entra_state');
	const verifier = cookies.get('entra_verifier');
	const next = safeNext(cookies.get('entra_next'));
	for (const name of ['entra_state', 'entra_verifier', 'entra_next']) {
		cookies.delete(name, { path: '/auth' });
	}

	if (url.searchParams.has('error')) redirect(303, '/signin?error=cancelled');
	if (!state || !code || !storedState || !verifier || state !== storedState) {
		redirect(303, '/signin?error=expired');
	}

	const { db } = getPlatform();
	let identity;
	let role;
	try {
		const tokens = await createEntraClient(config).validateAuthorizationCode(code, verifier);
		identity = identityFromTokens(tokens, config);
		const groups = identity.groups ?? (await fetchRoleGroupMembership(tokens.accessToken(), config.groups));
		role = resolveRole(groups, config.groups);
	} catch (err) {
		console.error('Sign-in failed', err);
		redirect(303, '/signin?error=failed');
	}

	if (!role) {
		await audit(db, {
			userId: null,
			action: 'sign_in_denied',
			target: identity.oid,
			details: { name: identity.name, email: identity.email }
		});
		redirect(303, '/signin?error=no-access');
	}

	const user = await upsertUserOnSignIn(db, identity, role);
	const { token, session } = await createSession(db, sessionSecret(), user.id);
	setSessionCookie(cookies, token, session.expiresAt);
	await audit(db, { userId: user.id, action: 'sign_in', details: { role } });

	redirect(303, next);
};

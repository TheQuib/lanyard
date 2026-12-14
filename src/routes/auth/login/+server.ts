import { error, redirect } from '@sveltejs/kit';
import { generateCodeVerifier, generateState } from 'arctic';
import { createEntraClient, SCOPES } from '#lib/server/auth/entra.ts';
import { safeNext } from '#lib/server/auth/cookies.ts';
import { entraConfig } from '#lib/server/settings.ts';
import type { RequestHandler } from './$types';

const TEN_MINUTES = 60 * 10;

export const GET: RequestHandler = ({ cookies, url }) => {
	const config = entraConfig();
	if (!config) error(404, 'Sign-in is not set up.');

	const state = generateState();
	const verifier = generateCodeVerifier();
	const authUrl = createEntraClient(config).createAuthorizationURL(state, verifier, SCOPES);
	authUrl.searchParams.set('prompt', 'select_account');

	const opts = { path: '/auth', httpOnly: true, sameSite: 'lax', maxAge: TEN_MINUTES } as const;
	cookies.set('entra_state', state, opts);
	cookies.set('entra_verifier', verifier, opts);
	cookies.set('entra_next', safeNext(url.searchParams.get('next')), opts);

	redirect(302, authUrl.toString(), { external: ['https://login.microsoftonline.com'] });
};

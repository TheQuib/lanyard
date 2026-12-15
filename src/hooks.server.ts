import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { createLocalPlatform } from '#lib/server/local.ts';
import { getPlatform, setPlatform } from '#lib/server/platform.ts';
import { checkSettings, dataDir, sessionSecret } from '#lib/server/settings.ts';
import { seedTemplates } from '#lib/server/templates.ts';
import { SESSION_COOKIE, validateSession } from '#lib/server/auth/session.ts';
import { readTheme, THEME_COOKIE } from '#lib/theme.ts';

export const init: ServerInit = async () => {
	if (building) return;
	checkSettings();
	setPlatform(createLocalPlatform(dataDir()));
	await seedTemplates(getPlatform().db);
};

/** Paths reachable without signing in. */
const PUBLIC_PATHS = ['/signin', '/auth/', '/healthz'];

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = null;
	event.locals.session = null;

	const token = event.cookies.get(SESSION_COOKIE);
	if (token) {
		const { session, user } = await validateSession(getPlatform().db, sessionSecret(), token);
		if (session) {
			event.locals.session = session;
			event.locals.user = user;
			event.cookies.set(SESSION_COOKIE, token, {
				path: '/',
				httpOnly: true,
				sameSite: 'lax',
				expires: session.expiresAt
			});
		} else {
			event.cookies.delete(SESSION_COOKIE, { path: '/' });
		}
	}

	const path = event.url.pathname;
	const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p));
	if (!event.locals.user && !isPublic) {
		const next = path === '/' ? '' : `?next=${encodeURIComponent(path + event.url.search)}`;
		redirect(303, `/signin${next}`);
	}

	// Light or dark is written into <html> here so the page never flashes the wrong colours.
	// Print pages (/print/badges, /print/calibrate) are always light: they show exactly what prints.
	const theme = path.startsWith('/print/') ? 'light' : readTheme(event.cookies.get(THEME_COOKIE));
	const response = await resolve(event, {
		transformPageChunk: ({ html }) => (theme === 'system' ? html : html.replace('<html lang="en"', `<html lang="en" data-theme="${theme}"`))
	});
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Referrer-Policy', 'same-origin');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	return response;
};

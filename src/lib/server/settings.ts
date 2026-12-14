import { dev } from '$app/env';
import * as variables from '$app/env/private';
import type { EntraConfig } from './auth/entra.ts';

const DEV_SESSION_SECRET = 'dev-only-session-secret-not-for-production-use';

export const dataDir = (): string => variables.DATA_DIR;

export function sessionSecret(): string {
	if (variables.SESSION_SECRET) return variables.SESSION_SECRET;
	if (dev) return DEV_SESSION_SECRET;
	throw new Error('SESSION_SECRET is not set');
}

/** Entra settings, or null when sign-in isn't configured (allowed only in development). */
export function entraConfig(): EntraConfig | null {
	const { ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET, PUBLIC_URL } = variables;
	if (!ENTRA_TENANT_ID || !ENTRA_CLIENT_ID || !ENTRA_CLIENT_SECRET || !PUBLIC_URL) {
		if (dev) return null;
		throw new Error(
			'Sign-in is not configured: set ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET and PUBLIC_URL'
		);
	}
	return {
		tenantId: ENTRA_TENANT_ID,
		clientId: ENTRA_CLIENT_ID,
		clientSecret: ENTRA_CLIENT_SECRET,
		redirectUri: `${PUBLIC_URL}/auth/callback`,
		groups: {
			admin: variables.ROLE_ADMIN_GROUP,
			operator: variables.ROLE_OPERATOR_GROUP,
			viewer: variables.ROLE_VIEWER_GROUP
		}
	};
}

/** Fails fast at startup if production settings are missing. */
export function checkSettings(): void {
	sessionSecret();
	const entra = entraConfig();
	if (entra && !entra.groups.admin && !entra.groups.operator && !entra.groups.viewer) {
		throw new Error('Set at least one of ROLE_ADMIN_GROUP, ROLE_OPERATOR_GROUP, ROLE_VIEWER_GROUP');
	}
}

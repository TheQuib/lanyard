import { decodeIdToken, MicrosoftEntraId, type OAuth2Tokens } from 'arctic';
import type { RoleGroups } from './roles.ts';

export interface EntraConfig {
	tenantId: string;
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	groups: RoleGroups;
}

export const SCOPES = ['openid', 'profile', 'email', 'User.Read'];

export function createEntraClient(config: EntraConfig): MicrosoftEntraId {
	return new MicrosoftEntraId(
		config.tenantId,
		config.clientId,
		config.clientSecret,
		config.redirectUri
	);
}

export interface EntraIdentity {
	oid: string;
	name: string;
	email: string | null;
	/** Group object IDs from the token, or null when Entra left them out (too many groups). */
	groups: string[] | null;
}

/**
 * Reads the user from the ID token. The token came straight from Entra's token
 * endpoint over TLS with our client secret, so its signature doesn't need checking
 * (OIDC Core 3.1.3.7), but issuer tenant and audience still must match.
 */
export function identityFromTokens(tokens: OAuth2Tokens, config: EntraConfig): EntraIdentity {
	const claims = decodeIdToken(tokens.idToken()) as Record<string, unknown>;

	if (claims.aud !== config.clientId) throw new Error('ID token audience mismatch');
	if (typeof claims.tid !== 'string' || claims.tid.toLowerCase() !== config.tenantId.toLowerCase()) {
		throw new Error('ID token tenant mismatch');
	}
	if (typeof claims.exp === 'number' && claims.exp * 1000 < Date.now() - 60_000) {
		throw new Error('ID token expired');
	}
	if (typeof claims.oid !== 'string') throw new Error('ID token has no oid');

	const email =
		(typeof claims.email === 'string' && claims.email) ||
		(typeof claims.preferred_username === 'string' && claims.preferred_username) ||
		null;
	const name = (typeof claims.name === 'string' && claims.name) || email || 'Unknown user';

	let groups: string[] | null = null;
	if (Array.isArray(claims.groups)) {
		groups = claims.groups.filter((g): g is string => typeof g === 'string');
	} else if (!hasGroupOverage(claims)) {
		groups = [];
	}

	return { oid: claims.oid, name, email, groups };
}

function hasGroupOverage(claims: Record<string, unknown>): boolean {
	const names = claims._claim_names;
	return !!names && typeof names === 'object' && 'groups' in names;
}

/**
 * When a user is in too many groups, Entra omits them from the token.
 * Ask Graph which of our role groups they belong to instead.
 */
export async function fetchRoleGroupMembership(
	accessToken: string,
	groups: RoleGroups,
	fetchFn: typeof fetch = fetch
): Promise<string[]> {
	const groupIds = Object.values(groups).filter((g): g is string => !!g);
	if (groupIds.length === 0) return [];
	const res = await fetchFn('https://graph.microsoft.com/v1.0/me/checkMemberGroups', {
		method: 'POST',
		headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ groupIds })
	});
	if (!res.ok) throw new Error(`Graph checkMemberGroups failed: ${res.status}`);
	const body = (await res.json()) as { value?: string[] };
	return body.value ?? [];
}

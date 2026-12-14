import { describe, expect, it, vi } from 'vitest';
import type { OAuth2Tokens } from 'arctic';
import { fetchRoleGroupMembership, identityFromTokens, type EntraConfig } from './entra.ts';

const config: EntraConfig = {
	tenantId: 'tenant-1',
	clientId: 'client-1',
	clientSecret: 's',
	redirectUri: 'https://badges.example.org/auth/callback',
	groups: { admin: 'g-admin', viewer: 'g-view' }
};

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const tokensWith = (claims: object) =>
	({ idToken: () => `${b64({ alg: 'RS256' })}.${b64(claims)}.sig` }) as unknown as OAuth2Tokens;

const base = { aud: 'client-1', tid: 'tenant-1', oid: 'u-1', name: 'Sam Ortiz', exp: Date.now() / 1000 + 600 };

describe('identityFromTokens', () => {
	it('reads name, email and groups', () => {
		const id = identityFromTokens(tokensWith({ ...base, preferred_username: 'sam@x.org', groups: ['g-view'] }), config);
		expect(id).toEqual({ oid: 'u-1', name: 'Sam Ortiz', email: 'sam@x.org', groups: ['g-view'] });
	});
	it('reports group overage as null groups', () => {
		const id = identityFromTokens(tokensWith({ ...base, _claim_names: { groups: 'src1' } }), config);
		expect(id.groups).toBeNull();
	});
	it('treats a missing groups claim as no groups', () => {
		expect(identityFromTokens(tokensWith(base), config).groups).toEqual([]);
	});
	it('rejects the wrong audience or tenant', () => {
		expect(() => identityFromTokens(tokensWith({ ...base, aud: 'other' }), config)).toThrow(/audience/);
		expect(() => identityFromTokens(tokensWith({ ...base, tid: 'other' }), config)).toThrow(/tenant/);
	});
});

describe('fetchRoleGroupMembership', () => {
	it('asks Graph only about configured role groups', async () => {
		const fetchFn = vi.fn(async () => Response.json({ value: ['g-admin'] }));
		const result = await fetchRoleGroupMembership('token', config.groups, fetchFn as typeof fetch);
		expect(result).toEqual(['g-admin']);
		const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		expect(JSON.parse(String(init.body))).toEqual({ groupIds: ['g-admin', 'g-view'] });
	});
});

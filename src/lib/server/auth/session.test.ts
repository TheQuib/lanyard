import { beforeEach, describe, expect, it } from 'vitest';
import { openSqlite } from '../db/sqlite.ts';
import type { AppDatabase } from '../db/index.ts';
import { sessions } from '../db/schema.ts';
import {
	createSession,
	invalidateSession,
	SESSION_TTL,
	sessionIdFromToken,
	validateSession
} from './session.ts';
import { upsertUserOnSignIn } from './users.ts';

const SECRET = 'x'.repeat(40);
let db: AppDatabase;
let userId: string;

beforeEach(async () => {
	db = openSqlite(':memory:', 'drizzle').db;
	const user = await upsertUserOnSignIn(db, { oid: 'oid-1', name: 'Pat Lee', email: 'pat@example.org' }, 'operator');
	userId = user.id;
});

describe('sessions', () => {
	it('stores an HMAC of the token, not the token', async () => {
		const { token, session } = await createSession(db, SECRET, userId);
		expect(session.id).not.toBe(token);
		expect(session.id).toBe(await sessionIdFromToken(token, SECRET));
	});

	it('validates and returns the user', async () => {
		const { token } = await createSession(db, SECRET, userId);
		const result = await validateSession(db, SECRET, token);
		expect(result.user?.name).toBe('Pat Lee');
		expect(result.user?.role).toBe('operator');
	});

	it('rejects a token checked with a different secret', async () => {
		const { token } = await createSession(db, SECRET, userId);
		expect((await validateSession(db, 'y'.repeat(40), token)).session).toBeNull();
	});

	it('expires and deletes old sessions', async () => {
		const t0 = Date.now();
		const { token } = await createSession(db, SECRET, userId, t0);
		expect((await validateSession(db, SECRET, token, t0 + SESSION_TTL + 1)).session).toBeNull();
		expect(await db.select().from(sessions)).toHaveLength(0);
	});

	it('renews once half the lifetime is used', async () => {
		const t0 = Date.now();
		const { token } = await createSession(db, SECRET, userId, t0);
		const later = t0 + SESSION_TTL * 0.75;
		const result = await validateSession(db, SECRET, token, later);
		expect(result.session?.expiresAt.getTime()).toBe(later + SESSION_TTL);
	});

	it('signs out', async () => {
		const { token, session } = await createSession(db, SECRET, userId);
		await invalidateSession(db, session.id);
		expect((await validateSession(db, SECRET, token)).session).toBeNull();
	});

	it('updates the role on the next sign-in', async () => {
		const again = await upsertUserOnSignIn(db, { oid: 'oid-1', name: 'Pat Lee', email: null }, 'viewer');
		expect(again.id).toBe(userId);
		expect(again.role).toBe('viewer');
	});
});

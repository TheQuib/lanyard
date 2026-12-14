import { eq } from 'drizzle-orm';
import type { AppDatabase } from '#lib/server/db/index.ts';
import { sessions, users, type Session, type User } from '#lib/server/db/schema.ts';

export const SESSION_COOKIE = 'lanyard_session';
/** A session ends 6–12 hours after its last use (renewed once half is used). */
export const SESSION_TTL = 12 * 60 * 60 * 1000;
const RENEW_WHEN_LEFT = SESSION_TTL / 2;

const encoder = new TextEncoder();

function toHex(bytes: ArrayBuffer | Uint8Array): string {
	return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Random token for the cookie. 160 bits. */
export function generateSessionToken(): string {
	return toHex(crypto.getRandomValues(new Uint8Array(20)));
}

/** The stored session id is an HMAC of the token, so a leaked database can't be replayed. */
export async function sessionIdFromToken(token: string, secret: string): Promise<string> {
	const key = await crypto.subtle.importKey(
		'raw',
		encoder.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(token)));
}

export async function createSession(
	db: AppDatabase,
	secret: string,
	userId: string,
	now = Date.now()
): Promise<{ token: string; session: Session }> {
	const token = generateSessionToken();
	const session: Session = {
		id: await sessionIdFromToken(token, secret),
		userId,
		expiresAt: new Date(now + SESSION_TTL),
		createdAt: new Date(now)
	};
	await db.insert(sessions).values(session);
	return { token, session };
}

export type SessionResult = { session: Session; user: User } | { session: null; user: null };

export async function validateSession(
	db: AppDatabase,
	secret: string,
	token: string,
	now = Date.now()
): Promise<SessionResult> {
	const id = await sessionIdFromToken(token, secret);
	const rows = await db
		.select({ session: sessions, user: users })
		.from(sessions)
		.innerJoin(users, eq(sessions.userId, users.id))
		.where(eq(sessions.id, id))
		.limit(1);
	const row = rows[0];
	if (!row) return { session: null, user: null };

	if (row.session.expiresAt.getTime() <= now) {
		await db.delete(sessions).where(eq(sessions.id, id));
		return { session: null, user: null };
	}
	if (row.session.expiresAt.getTime() - now < RENEW_WHEN_LEFT) {
		row.session.expiresAt = new Date(now + SESSION_TTL);
		await db.update(sessions).set({ expiresAt: row.session.expiresAt }).where(eq(sessions.id, id));
	}
	return row;
}

export async function invalidateSession(db: AppDatabase, sessionId: string): Promise<void> {
	await db.delete(sessions).where(eq(sessions.id, sessionId));
}

export async function invalidateUserSessions(db: AppDatabase, userId: string): Promise<void> {
	await db.delete(sessions).where(eq(sessions.userId, userId));
}

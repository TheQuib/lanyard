import { eq } from 'drizzle-orm';
import type { Role } from '#lib/roles.ts';
import type { AppDatabase } from '#lib/server/db/index.ts';
import { users, type User } from '#lib/server/db/schema.ts';

/** Creates or refreshes the user record on sign-in. Role comes from Entra each time. */
export async function upsertUserOnSignIn(
	db: AppDatabase,
	identity: { oid: string; name: string; email: string | null },
	role: Role,
	now = new Date()
): Promise<User> {
	const [user] = await db
		.insert(users)
		.values({ entraOid: identity.oid, name: identity.name, email: identity.email, role, lastLogin: now })
		.onConflictDoUpdate({
			target: users.entraOid,
			set: { name: identity.name, email: identity.email, role, lastLogin: now }
		})
		.returning();
	return user;
}

export async function findUserByOid(db: AppDatabase, oid: string): Promise<User | undefined> {
	const rows = await db.select().from(users).where(eq(users.entraOid, oid)).limit(1);
	return rows[0];
}

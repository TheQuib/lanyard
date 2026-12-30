import { eq } from 'drizzle-orm';
import { DEFAULT_ORGANIZATION, type Organization } from '#lib/config.ts';
import type { AppDatabase } from './db/index.ts';
import { appSettings, type User } from './db/schema.ts';
import { audit } from './audit.ts';

export class OrganizationError extends Error {}

const KEY = 'organization';
const MAX = { name: 80, shortName: 40 };
type Saved = { name: string; shortName: string | null };

async function read(db: AppDatabase): Promise<Saved> {
	const [row] = await db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, KEY));
	return (row?.value as Saved | undefined) ?? DEFAULT_ORGANIZATION;
}

/** The organization's names, for showing. */
export async function getOrganization(db: AppDatabase): Promise<Organization> {
	const { name, shortName } = await read(db);
	return { name, shortName: shortName || name };
}

/** The names as entered, for the admin form: a blank short name stays blank. */
export async function organizationForm(db: AppDatabase): Promise<{ name: string; shortName: string }> {
	const { name, shortName } = await read(db);
	return { name, shortName: shortName ?? '' };
}

function clean(raw: unknown, max: number, label: string): string {
	const v = (typeof raw === 'string' ? raw : '').replace(/\s+/g, ' ').trim();
	if (v.length > max) throw new OrganizationError(`Keep the ${label} to ${max} characters.`);
	return v;
}

export async function saveOrganization(db: AppDatabase, user: User, input: { name: unknown; shortName?: unknown }): Promise<void> {
	const name = clean(input.name, MAX.name, 'name');
	if (!name) throw new OrganizationError('Enter a name.');
	const shortName = clean(input.shortName, MAX.shortName, 'short name') || null;
	const before = await read(db);
	if (before.name === name && (before.shortName || null) === shortName) return;
	const row = { value: { name, shortName } satisfies Saved, updatedBy: user.id, updatedAt: new Date() };
	await db.insert(appSettings).values({ key: KEY, ...row }).onConflictDoUpdate({ target: appSettings.key, set: row });
	await audit(db, { userId: user.id, action: 'organization_update', details: { from: before.name, name, shortName } });
}

import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_ORGANIZATION } from '#lib/config.ts';
import { listAudit } from './audit.ts';
import type { AppDatabase } from './db/index.ts';
import { users, type User } from './db/schema.ts';
import { openSqlite } from './db/sqlite.ts';
import { getOrganization, OrganizationError, organizationForm, saveOrganization } from './organization.ts';

let db: AppDatabase;
let admin: User;
beforeEach(async () => {
	db = openSqlite(':memory:', 'drizzle').db;
	[admin] = await db.insert(users).values({ entraOid: 'o', name: 'Dana', role: 'admin' }).returning();
});
const log = async () => (await listAudit(db, { group: 'organization', userId: null, before: null })).entries.map((e) => e.what);

describe('organization', () => {
	it('starts with the built-in names', async () => {
		expect(await getOrganization(db)).toEqual(DEFAULT_ORGANIZATION);
	});
	it('saves tidied names, replaces them, and logs each change once', async () => {
		await saveOrganization(db, admin, { name: '  Pine   Creek Schools ', shortName: 'Pine Creek' });
		expect(await getOrganization(db)).toEqual({ name: 'Pine Creek Schools', shortName: 'Pine Creek' });
		await saveOrganization(db, admin, { name: 'Pine Creek Schools', shortName: 'Pine Creek' });
		await saveOrganization(db, admin, { name: 'Pine Creek Schools', shortName: ' ' });
		expect(await getOrganization(db)).toEqual({ name: 'Pine Creek Schools', shortName: 'Pine Creek Schools' });
		expect(await organizationForm(db)).toEqual({ name: 'Pine Creek Schools', shortName: '' });
		const lines = await log();
		expect(lines).toHaveLength(2);
		expect(lines).toContain('Renamed the organization from Jersey Shore Area School District to Pine Creek Schools');
	});
	it('refuses a blank or overlong name', async () => {
		await expect(saveOrganization(db, admin, { name: ' ' })).rejects.toBeInstanceOf(OrganizationError);
		await expect(saveOrganization(db, admin, { name: 'x'.repeat(81) })).rejects.toThrow('80');
		expect(await getOrganization(db)).toEqual(DEFAULT_ORGANIZATION);
	});
});

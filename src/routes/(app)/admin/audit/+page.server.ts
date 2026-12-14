import { asc } from 'drizzle-orm';
import { AUDIT_GROUPS } from '#lib/audit-labels.ts';
import { listAudit, parseAuditFilters } from '#lib/server/audit.ts';
import { users } from '#lib/server/db/schema.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'admin');
	const { db } = getPlatform();
	const filters = parseAuditFilters(url.searchParams);
	const [log, people] = await Promise.all([listAudit(db, filters), db.select({ id: users.id, name: users.name }).from(users).orderBy(asc(users.name))]);
	return {
		filters,
		...log,
		users: people,
		groups: Object.entries(AUDIT_GROUPS).map(([value, g]) => ({ value, label: g.label }))
	};
};

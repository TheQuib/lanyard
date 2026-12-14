import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { AUDIT_GROUPS, describeAudit, type AuditGroup } from '#lib/audit-labels.ts';
import type { AppDatabase } from './db/index.ts';
import { auditLog, people, templates, users } from './db/schema.ts';

export async function audit(
	db: AppDatabase,
	entry: { userId: string | null; action: string; target?: string; details?: Record<string, unknown> }
): Promise<void> {
	await db.insert(auditLog).values({
		userId: entry.userId,
		action: entry.action,
		target: entry.target ?? null,
		details: entry.details ?? null
	});
}

export const AUDIT_PAGE = 100;

export interface AuditFilters {
	group: AuditGroup | null;
	userId: string | null;
	/** Show entries older than this time (ms), for paging. */
	before: number | null;
}

export function parseAuditFilters(params: URLSearchParams): AuditFilters {
	const group = params.get('group');
	const before = Number(params.get('before'));
	return {
		group: group && group in AUDIT_GROUPS ? (group as AuditGroup) : null,
		userId: params.get('user') || null,
		before: Number.isFinite(before) && before > 0 ? before : null
	};
}

/** Audit entries, newest first, with names for the user and the target where known. */
export async function listAudit(db: AppDatabase, f: AuditFilters, limit = AUDIT_PAGE) {
	const conditions = [
		f.group ? inArray(auditLog.action, [...AUDIT_GROUPS[f.group].actions]) : undefined,
		f.userId ? eq(auditLog.userId, f.userId) : undefined,
		f.before ? lt(auditLog.createdAt, new Date(f.before)) : undefined
	];
	const rows = await db
		.select({
			id: auditLog.id,
			at: auditLog.createdAt,
			action: auditLog.action,
			target: auditLog.target,
			details: auditLog.details,
			userName: users.name,
			personName: sql<string | null>`${people.firstName} || ' ' || ${people.lastName}`,
			personId: people.id,
			targetUserName: sql<string | null>`(select name from users u2 where u2.id = ${auditLog.target})`,
			templateName: templates.name
		})
		.from(auditLog)
		.leftJoin(users, eq(users.id, auditLog.userId))
		.leftJoin(people, eq(people.id, auditLog.target))
		.leftJoin(templates, eq(templates.id, auditLog.target))
		.where(and(...conditions))
		.orderBy(desc(auditLog.createdAt), desc(sql`${auditLog}.rowid`))
		.limit(limit + 1);
	const more = rows.length > limit;
	return {
		more,
		entries: rows.slice(0, limit).map((r) => {
			const targetName = r.personName ?? r.templateName ?? r.targetUserName ?? null;
			return {
				id: r.id,
				at: r.at.getTime(),
				action: r.action,
				who: r.userName ?? (r.action === 'sign_in_denied' ? String(r.details?.email ?? r.details?.name ?? 'Unknown') : 'System'),
				what: describeAudit(r.action, r.details ?? null, targetName),
				personId: r.personId ?? null
			};
		})
	};
}

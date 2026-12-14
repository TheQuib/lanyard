import { listAudit, parseAuditFilters } from '#lib/server/audit.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import type { RequestHandler } from './$types';

const cell = (v: string) => (/[",\n\r]/.test(v) || /^[=+\-@]/.test(v) ? `"${(/^[=+\-@]/.test(v) ? "'" : '') + v.replace(/"/g, '""')}"` : v);

/** The filtered audit log as CSV, up to 50,000 rows. */
export const GET: RequestHandler = async ({ locals, url }) => {
	requireRole(locals, 'admin');
	const { entries } = await listAudit(getPlatform().db, { ...parseAuditFilters(url.searchParams), before: null }, 50_000);
	const lines = [['When', 'Who', 'What', 'Action'], ...entries.map((e) => [new Date(e.at).toISOString(), e.who, e.what, e.action])];
	const body = lines.map((l) => l.map(cell).join(',')).join('\r\n') + '\r\n';
	return new Response(body, {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="lanyard-audit-${new Date().toISOString().slice(0, 10)}.csv"`
		}
	});
};

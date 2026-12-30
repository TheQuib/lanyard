import { importTemplateCsv } from '#lib/roster/template.ts';
import { listFields } from '#lib/server/fields.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import type { RequestHandler } from './$types';

/** A blank people CSV with the built-in columns and this district's custom fields. */
export const GET: RequestHandler = async ({ locals }) => {
	requireRole(locals, 'admin');
	const fields = await listFields(getPlatform().db);
	return new Response(importTemplateCsv(fields.map((f) => f.name)), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': 'attachment; filename="lanyard-import-template.csv"',
			'cache-control': 'no-store'
		}
	});
};

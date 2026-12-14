import { json } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { logPrints, PrintError } from '#lib/server/print.ts';
import type { RequestHandler } from './$types';

/** POST {items: [{personId, templateId}], reason?} after badges come out of the printer. */
export const POST: RequestHandler = async ({ request, locals }) => {
	const user = requireRole(locals, 'operator');
	const body = await request.json().catch(() => null);
	try {
		const result = await logPrints(getPlatform(), user, { items: Array.isArray(body?.items) ? body.items : [], reason: body?.reason ?? null });
		return json({ ok: true, ...result });
	} catch (err) {
		if (err instanceof PrintError) return json({ ok: false, error: err.message }, { status: err.status });
		throw err;
	}
};

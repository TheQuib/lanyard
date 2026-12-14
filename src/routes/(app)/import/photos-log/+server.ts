import { json } from '@sveltejs/kit';
import { audit } from '#lib/server/audit.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import type { RequestHandler } from './$types';

const count = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1e6 ? (v as number) : 0);

/** One summary line in the audit log per photo import (each photo is logged on its own too). */
export const POST: RequestHandler = async ({ locals, request }) => {
	const user = requireRole(locals, 'operator');
	const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
	const details = { saved: count(body.saved), skipped: count(body.skipped), failed: count(body.failed), unmatched: count(body.unmatched) };
	if (details.saved + details.skipped + details.failed === 0) return json({ ok: true });
	await audit(getPlatform().db, { userId: user.id, action: 'photo_import', details });
	return json({ ok: true });
};

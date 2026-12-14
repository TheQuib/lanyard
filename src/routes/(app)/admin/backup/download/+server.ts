import { error } from '@sveltejs/kit';
import { audit } from '#lib/server/audit.ts';
import { BackupError, createBackup } from '#lib/server/backup/index.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { dataDir } from '#lib/server/settings.ts';
import type { RequestHandler } from './$types';

/** POST so a link or prefetch can't start a multi-gigabyte download by accident. */
export const POST: RequestHandler = async ({ locals }) => {
	const user = requireRole(locals, 'admin');
	const { db } = getPlatform();
	try {
		const { stream, photos, bytes } = await createBackup(db, dataDir());
		await audit(db, { userId: user.id, action: 'backup_download', details: { photos, bytes } });
		const stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
		return new Response(stream, {
			headers: {
				'content-type': 'application/zip',
				'content-length': String(bytes),
				'content-disposition': `attachment; filename="lanyard-backup-${stamp}.zip"`,
				'cache-control': 'no-store'
			}
		});
	} catch (err) {
		if (err instanceof BackupError) error(507, err.message);
		throw err;
	}
};

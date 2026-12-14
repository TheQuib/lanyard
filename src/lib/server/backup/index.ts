import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import type { AppDatabase } from '../db/index.ts';
import { MAX_ZIP_BYTES, zipSize, zipStream, type ZipSource } from './zip-writer.ts';

export class BackupError extends Error {}

const README = `Lanyard backup

lanyard.db  The database: people, photos list, templates, print log, users and audit log.
photos/     Every photo file.

To restore:
1. Stop Lanyard (docker compose down).
2. Replace the contents of the data volume (/data) with lanyard.db and the photos folder from this zip.
3. Start Lanyard (docker compose up -d).

Keep backups somewhere safe: they contain student names and photos.
`;

async function walk(dir: string, base: string): Promise<{ rel: string; full: string; size: number; mtime: Date }[]> {
	let entries;
	try {
		entries = await readdir(dir, { withFileTypes: true });
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
		throw err;
	}
	const out: { rel: string; full: string; size: number; mtime: Date }[] = [];
	for (const e of entries) {
		const full = path.join(dir, e.name);
		if (e.isDirectory()) out.push(...(await walk(full, base)));
		else if (e.isFile() && !e.name.endsWith('.tmp')) {
			const s = await stat(full);
			out.push({ rel: path.relative(base, full).split(path.sep).join('/'), full, size: s.size, mtime: s.mtime });
		}
	}
	return out;
}

/**
 * A zip of a consistent database snapshot (SQLite `VACUUM INTO`) and every photo.
 * The snapshot is deleted once the stream finishes or is cancelled.
 */
export async function createBackup(db: AppDatabase, dataDir: string): Promise<{ stream: ReadableStream<Uint8Array>; photos: number; bytes: number }> {
	const tmp = await mkdtemp(path.join(tmpdir(), 'lanyard-backup-'));
	const snapshot = path.join(tmp, 'lanyard.db');
	try {
		await db.run(sql`VACUUM INTO ${snapshot}`);
		const photos = await walk(path.join(dataDir, 'photos'), dataDir);
		const now = new Date();
		const sources: ZipSource[] = [
			{ name: 'README.txt', data: new TextEncoder().encode(README), modified: now },
			{ name: 'lanyard.db', data: { path: snapshot, size: (await stat(snapshot)).size }, modified: now },
			...photos.map((p) => ({ name: p.rel, data: { path: p.full, size: p.size }, modified: p.mtime }))
		];
		const bytes = zipSize(sources);
		if (bytes > MAX_ZIP_BYTES) throw new BackupError('The backup is over 4 GB. Back up the data folder on the server instead (see the admin guide).');
		const inner = zipStream(sources);
		const reader = inner.getReader();
		const cleanup = () => rm(tmp, { recursive: true, force: true });
		const stream = new ReadableStream<Uint8Array>({
			async pull(c) {
				try {
					const { value, done } = await reader.read();
					if (done) {
						c.close();
						await cleanup();
					} else c.enqueue(value);
				} catch (err) {
					c.error(err);
					await cleanup();
				}
			},
			async cancel() {
				await reader.cancel();
				await cleanup();
			}
		});
		return { stream, photos: photos.length, bytes };
	} catch (err) {
		await rm(tmp, { recursive: true, force: true });
		throw err;
	}
}

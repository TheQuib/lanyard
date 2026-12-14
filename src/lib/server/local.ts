// Wires the local (Docker / Node) adapters. A Cloudflare entry would replace this file.
import path from 'node:path';
import { openSqlite } from './db/sqlite.ts';
import { createFilesystemStorage } from './storage/filesystem.ts';
import type { Platform } from './platform.ts';

export function createLocalPlatform(dataDir: string): Platform {
	const root = path.resolve(dataDir);
	const migrations = path.resolve(process.env.MIGRATIONS_DIR ?? 'drizzle');
	const { db, batch } = openSqlite(path.join(root, 'lanyard.db'), migrations);
	return { db, batch, photos: createFilesystemStorage(path.join(root, 'photos')) };
}

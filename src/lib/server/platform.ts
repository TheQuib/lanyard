import type { BatchItem } from 'drizzle-orm/batch';
import type { AppDatabase } from './db/index.ts';
import type { PhotoStorage } from './storage/index.ts';

/** The adapters the app runs on. Set once at startup by the host-specific entry. */
export interface Platform {
	db: AppDatabase;
	photos: PhotoStorage;
	/** Runs write queries all-or-nothing. Build them with `db` but don't await them. */
	batch(queries: BatchItem<'sqlite'>[]): Promise<void>;
}

let current: Platform | undefined;

export function setPlatform(platform: Platform): void {
	current = platform;
}

export function getPlatform(): Platform {
	if (!current) throw new Error('Platform not initialised');
	return current;
}

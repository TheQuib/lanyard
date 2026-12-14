import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import * as schema from './schema.ts';

export { schema };

/**
 * The database the app talks to. Any Drizzle SQLite driver fits (better-sqlite3
 * today, D1 later). Rules for code outside the adapter:
 * - always `await` queries; never rely on synchronous results
 * - no interactive transactions (D1 has none); use `db.batch` behind a helper if needed
 */
export type AppDatabase = BaseSQLiteDatabase<'sync' | 'async', unknown, typeof schema>;

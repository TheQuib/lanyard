// Local adapter: SQLite file via better-sqlite3. Node-only code belongs here.
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import * as schema from './schema.ts';
import type { BatchItem } from 'drizzle-orm/batch';
import type { AppDatabase } from './index.ts';

export interface SqliteHandle {
	db: AppDatabase;
	/** Raw connection, for backups. Adapter-only. */
	sqlite: Database.Database;
	batch(queries: BatchItem<'sqlite'>[]): Promise<void>;
	close(): void;
}

/** Opens (or creates) the database file and applies pending migrations. */
export function openSqlite(file: string, migrationsFolder: string): SqliteHandle {
	if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
	const sqlite = new Database(file);
	sqlite.pragma('journal_mode = WAL');
	sqlite.pragma('foreign_keys = ON');
	sqlite.pragma('busy_timeout = 5000');
	const db = drizzle(sqlite, { schema });
	migrate(db, { migrationsFolder });
	// better-sqlite3 transactions must be synchronous; its query builders run synchronously.
	const runAll = sqlite.transaction((queries: BatchItem<'sqlite'>[]) => {
		for (const q of queries) (q as unknown as { run(): unknown }).run();
	});
	return {
		db: db as unknown as AppDatabase,
		sqlite,
		batch: async (queries) => {
			if (queries.length) runAll(queries);
		},
		close: () => sqlite.close()
	};
}

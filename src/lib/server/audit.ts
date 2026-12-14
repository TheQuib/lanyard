import type { AppDatabase } from './db/index.ts';
import { auditLog } from './db/schema.ts';

export async function audit(
	db: AppDatabase,
	entry: { userId: string | null; action: string; target?: string; details?: Record<string, unknown> }
): Promise<void> {
	await db.insert(auditLog).values({
		userId: entry.userId,
		action: entry.action,
		target: entry.target ?? null,
		details: entry.details ?? null
	});
}

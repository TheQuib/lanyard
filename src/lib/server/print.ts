import { withBuildingNames } from './buildings.ts';
import { error } from '@sveltejs/kit';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import type { AppDatabase } from './db/index.ts';
import { people, printJobs, templates, users, type User } from './db/schema.ts';
import { audit } from './audit.ts';
import { canEditBuilding } from './guard.ts';
import type { Platform } from './platform.ts';
import type { BadgePerson } from '#lib/badge/data.ts';

export const MAX_BATCH = 500;

/** People to print, in the order asked. Throws if any are missing or outside the user's buildings. */
export async function loadPrintPeople(db: AppDatabase, user: User, ids: string[]): Promise<(BadgePerson & { id: string })[]> {
	const unique = [...new Set(ids.filter(Boolean))];
	if (unique.length === 0) error(400, 'No one was picked to print.');
	if (unique.length > MAX_BATCH) error(400, `Print at most ${MAX_BATCH} badges at a time.`);
	const rows = await db.select().from(people).where(inArray(people.id, unique));
	const byId = new Map(rows.map((r) => [r.id, r]));
	return withBuildingNames(db, unique.map((id) => {
		const p = byId.get(id);
		if (!p) error(404, 'Someone on this list no longer exists.');
		if (!canEditBuilding(user, p.building)) error(403, `You can't print badges for ${p.firstName} ${p.lastName}.`);
		return {
			id: p.id,
			externalId: p.externalId,
			type: p.type,
			firstName: p.firstName,
			lastName: p.lastName,
			building: p.building,
			grade: p.grade,
			title: p.title,
			customFields: p.customFields ?? {},
			photoId: p.photoId
		};
	}));
}

export type PrintReason = 'new' | 'replacement' | 'reprint';
export const REPRINT_REASONS = ['replacement', 'reprint'] as const;

export class PrintError extends Error {
	constructor(message: string, readonly status = 400) {
		super(message);
	}
}

/** Which of these people have printed before. */
export async function printedBefore(db: AppDatabase, personIds: string[]): Promise<Set<string>> {
	if (!personIds.length) return new Set();
	const rows = await db.selectDistinct({ id: printJobs.personId }).from(printJobs).where(inArray(printJobs.personId, personIds));
	return new Set(rows.map((r) => r.id));
}

/**
 * Records a print run. First badges are logged as "new"; anyone printed before needs
 * `reason` (replacement or reprint). Everything in one run shares a batch id.
 */
export async function logPrints(
	p: Platform,
	user: User,
	input: { items: { personId: string; templateId: string }[]; reason?: string | null }
): Promise<{ count: number; batchId: string }> {
	const items = input.items.filter((i) => i && typeof i.personId === 'string' && typeof i.templateId === 'string');
	if (!items.length) throw new PrintError('Nothing to log.');
	if (items.length > MAX_BATCH) throw new PrintError(`Log at most ${MAX_BATCH} badges at a time.`);
	const reason = REPRINT_REASONS.find((r) => r === input.reason) ?? null;

	// Checks every person is in the user's buildings (throws otherwise).
	await loadPrintPeople(p.db, user, items.map((i) => i.personId));
	const templateIds = [...new Set(items.map((i) => i.templateId))];
	const found = await p.db.select({ id: templates.id }).from(templates).where(inArray(templates.id, templateIds));
	if (found.length !== templateIds.length) throw new PrintError('A template on this print run no longer exists.');

	const before = await printedBefore(p.db, items.map((i) => i.personId));

	const batchId = crypto.randomUUID();
	const printedAt = new Date();
	const seen = new Set<string>();
	const rows = items
		.filter((i) => !seen.has(i.personId) && seen.add(i.personId))
		.map((i) => ({ personId: i.personId, templateId: i.templateId, printedBy: user.id, printedAt, batchId, reason: (before.has(i.personId) ? (reason ?? 'reprint') : 'new') as PrintReason }));
	for (let i = 0; i < rows.length; i += 100) await p.db.insert(printJobs).values(rows.slice(i, i + 100));
	await audit(p.db, { userId: user.id, action: 'print', target: batchId, details: { count: rows.length, reprints: before.size, reason } });
	return { count: rows.length, batchId };
}

export interface PrintBatch {
	batchId: string;
	printedAt: number;
	printedBy: string;
	count: number;
	names: string[];
	reasons: PrintReason[];
}

/** Recent print runs that include someone in `scope`. */
export async function recentBatches(db: AppDatabase, scope: string[] | null, limit = 25): Promise<PrintBatch[]> {
	const scopeSql = scope === null ? sql`1` : scope.length ? inArray(people.building, scope) : sql`0`;
	const rows = await db
		.select({
			batchId: sql<string>`coalesce(${printJobs.batchId}, ${printJobs.id})`,
			printedAt: sql<number>`max(${printJobs.printedAt})`,
			printedBy: users.name,
			count: sql<number>`count(*)`,
			names: sql<string>`group_concat(${people.firstName} || ' ' || ${people.lastName}, '|')`,
			reasons: sql<string>`group_concat(distinct ${printJobs.reason})`
		})
		.from(printJobs)
		.innerJoin(people, eq(people.id, printJobs.personId))
		.innerJoin(users, eq(users.id, printJobs.printedBy))
		.where(scopeSql)
		.groupBy(sql`coalesce(${printJobs.batchId}, ${printJobs.id})`)
		.orderBy(desc(sql`max(${printJobs.printedAt})`), desc(sql`max(${printJobs}.rowid)`))
		.limit(limit);
	return rows.map((r) => ({
		batchId: r.batchId,
		printedAt: Number(r.printedAt),
		printedBy: r.printedBy,
		count: Number(r.count),
		names: (r.names ?? '').split('|').slice(0, 3),
		reasons: (r.reasons ?? '').split(',').filter(Boolean) as PrintReason[]
	}));
}

import { and, asc, count, eq, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { AppDatabase } from '../db/index.ts';
import { people, printJobs, type Person } from '../db/schema.ts';

export const PAGE_SIZE = 50;

export interface PeopleFilters {
	q: string;
	type: 'student' | 'staff' | null;
	grade: string | null;
	needsPhoto: boolean;
	notPrinted: boolean;
	inactive: boolean;
	page: number;
}

/** Buildings the viewer may see: a list, or null for all. */
export type BuildingScope = string[] | null;

export function parseFilters(params: URLSearchParams): PeopleFilters {
	const type = params.get('type');
	const page = Number(params.get('page'));
	return {
		q: (params.get('q') ?? '').trim().slice(0, 100),
		type: type === 'student' || type === 'staff' ? type : null,
		grade: params.get('grade') || null,
		needsPhoto: params.get('photo') === 'missing',
		notPrinted: params.get('printed') === 'no',
		inactive: params.get('status') === 'inactive',
		page: Number.isInteger(page) && page > 1 ? page : 1
	};
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => '\\' + c);

/** Fully qualified, because Drizzle leaves column names bare inside select lists. */
const personIdRef = sql.raw('"people"."id"');

const notPrintedSql = sql`not exists (select 1 from ${printJobs} where ${printJobs.personId} = ${personIdRef})`;

function scopeCondition(scope: BuildingScope): SQL | undefined {
	if (scope === null) return undefined;
	if (scope.length === 0) return sql`0`;
	return inArray(people.building, scope);
}

/** Natural order for grades: PK, K, 1…12, then anything else alphabetically. */
export function compareGrades(a: string, b: string): number {
	const rank = (g: string) => {
		const u = g.toUpperCase();
		if (u === 'PK' || u === 'PREK' || u === 'P') return -2;
		if (u === 'K' || u === 'KG') return -1;
		const n = Number(g);
		return Number.isFinite(n) ? n : 100;
	};
	return rank(a) - rank(b) || a.localeCompare(b);
}

export async function searchPeople(db: AppDatabase, scope: BuildingScope, f: PeopleFilters, opts: { limit?: number } = {}) {
	const limit = opts.limit ?? PAGE_SIZE;
	const conditions: (SQL | undefined)[] = [scopeCondition(scope), eq(people.active, !f.inactive)];
	for (const word of f.q.split(/\s+/).filter(Boolean)) {
		const like = `%${escapeLike(word)}%`;
		conditions.push(
			or(
				sql`${people.firstName} like ${like} escape '\\'`,
				sql`${people.lastName} like ${like} escape '\\'`,
				sql`${people.externalId} like ${like} escape '\\'`
			)
		);
	}
	if (f.type) conditions.push(eq(people.type, f.type));
	if (f.grade) conditions.push(eq(people.grade, f.grade));
	if (f.needsPhoto) conditions.push(isNull(people.photoId));
	if (f.notPrinted) conditions.push(notPrintedSql);
	const where = and(...conditions);

	const lastPrintedAt = sql<number | null>`(select max(${printJobs.printedAt}) from ${printJobs} where ${printJobs.personId} = ${personIdRef})`;
	const lastReason = sql<string | null>`(select ${printJobs.reason} from ${printJobs} where ${printJobs.personId} = ${personIdRef} order by ${printJobs.printedAt} desc limit 1)`;

	const [rows, [{ total }]] = await Promise.all([
		db
			.select({
				id: people.id,
				externalId: people.externalId,
				type: people.type,
				firstName: people.firstName,
				lastName: people.lastName,
				building: people.building,
				grade: people.grade,
				title: people.title,
				photoId: people.photoId,
				lastPrintedAt,
				lastReason
			})
			.from(people)
			.where(where)
			.orderBy(asc(sql`lower(${people.lastName})`), asc(sql`lower(${people.firstName})`), asc(people.externalId))
			.limit(limit)
			.offset((f.page - 1) * limit),
		db.select({ total: count() }).from(people).where(where)
	]);

	return {
		total,
		rows: rows.map((r) => ({ ...r, hasPhoto: r.photoId !== null, lastReason: r.lastReason as 'new' | 'replacement' | 'reprint' | null }))
	};
}

/** Counts for the header and filter chips: active people in scope, ignoring other filters. */
export async function scopeCounts(db: AppDatabase, scope: BuildingScope) {
	const base = and(scopeCondition(scope), eq(people.active, true));
	const [[all], [noPhoto], [notPrinted], grades] = await Promise.all([
		db.select({ n: count() }).from(people).where(base),
		db.select({ n: count() }).from(people).where(and(base, isNull(people.photoId))),
		db.select({ n: count() }).from(people).where(and(base, notPrintedSql)),
		db.selectDistinct({ g: people.grade }).from(people).where(and(base, isNotNull(people.grade)))
	]);
	return {
		total: all.n,
		needsPhoto: noPhoto.n,
		notPrinted: notPrinted.n,
		grades: grades.map((g) => g.g!).sort(compareGrades)
	};
}

export async function getPersonInScope(db: AppDatabase, scope: BuildingScope, id: string) {
	const rows = await db
		.select()
		.from(people)
		.where(and(eq(people.id, id), scopeCondition(scope)))
		.limit(1);
	const person: Person | undefined = rows[0];
	if (!person) return null;
	const prints = await db
		.select({ printedAt: printJobs.printedAt, reason: printJobs.reason })
		.from(printJobs)
		.where(eq(printJobs.personId, id))
		.orderBy(sql`${printJobs.printedAt} desc`)
		.limit(1);
	return { person, lastPrint: prints[0] ?? null };
}

/** Names of the extra columns people have, for template fields. */
export async function customFieldKeys(db: AppDatabase): Promise<string[]> {
	const rows = await db.all<{ key: string }>(sql`select distinct j.key as key from people, json_each(people.custom_fields) j order by 1 limit 100`);
	return rows.map((r) => r.key);
}

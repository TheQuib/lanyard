import { and, asc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { AppDatabase } from '../db/index.ts';
import { people, type Person } from '../db/schema.ts';
import { compareGrades, type BuildingScope } from '../roster/search.ts';

export const MAX_QUEUE = 2000;

export interface QueuePerson {
	id: string;
	externalId: string;
	firstName: string;
	lastName: string;
	detail: string;
	photoId: string | null;
}

/** "240412 · Grade 9 · Homeroom 112" */
export function queueDetail(p: Pick<Person, 'externalId' | 'type' | 'grade' | 'title' | 'customFields'>): string {
	const homeroomKey = Object.keys(p.customFields).find((k) => /home\s*room/i.test(k));
	const room = homeroomKey ? p.customFields[homeroomKey] : null;
	return [
		p.externalId,
		p.type === 'student' ? (p.grade ? `Grade ${p.grade}` : null) : p.title,
		room ? (/^\d/.test(room) ? `Homeroom ${room}` : room) : null
	]
		.filter(Boolean)
		.join(' · ');
}

export function toQueuePerson(p: Person): QueuePerson {
	return { id: p.id, externalId: p.externalId, firstName: p.firstName, lastName: p.lastName, detail: queueDetail(p), photoId: p.photoId };
}

export async function loadQueue(
	db: AppDatabase,
	scope: BuildingScope,
	opts: { grade: string | null; type: 'student' | 'staff' | null; includeWithPhotos: boolean }
): Promise<QueuePerson[]> {
	const conditions: (SQL | undefined)[] = [eq(people.active, true)];
	if (scope !== null) conditions.push(scope.length ? inArray(people.building, scope) : sql`0`);
	if (opts.grade) conditions.push(eq(people.grade, opts.grade));
	if (opts.type) conditions.push(eq(people.type, opts.type));
	if (!opts.includeWithPhotos) conditions.push(isNull(people.photoId));
	const rows = await db
		.select()
		.from(people)
		.where(and(...conditions))
		.orderBy(asc(sql`lower(${people.lastName})`), asc(sql`lower(${people.firstName})`))
		.limit(MAX_QUEUE);
	return rows.map(toQueuePerson);
}

/** Grades with how many active people in scope still need photos, for the Photos page. */
export async function photoNeedsByGrade(db: AppDatabase, scope: BuildingScope) {
	const conditions: (SQL | undefined)[] = [eq(people.active, true)];
	if (scope !== null) conditions.push(scope.length ? inArray(people.building, scope) : sql`0`);
	const rows = await db
		.select({
			type: people.type,
			grade: people.grade,
			total: sql<number>`count(*)`,
			needed: sql<number>`sum(case when ${people.photoId} is null then 1 else 0 end)`
		})
		.from(people)
		.where(and(...conditions))
		.groupBy(people.type, people.grade);
	const students = rows
		.filter((r) => r.type === 'student')
		.sort((a, b) => compareGrades(a.grade ?? '', b.grade ?? ''));
	const staff = rows.filter((r) => r.type === 'staff').reduce((acc, r) => ({ total: acc.total + r.total, needed: acc.needed + r.needed }), { total: 0, needed: 0 });
	return { grades: students.map((r) => ({ grade: r.grade, total: r.total, needed: r.needed })), staff };
}

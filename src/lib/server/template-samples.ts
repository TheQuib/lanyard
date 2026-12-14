import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import type { BadgePerson } from '#lib/badge/data.ts';
import type { AppDatabase } from './db/index.ts';
import { people } from './db/schema.ts';
import { withBuildingNames } from './buildings.ts';

export type Sample = { key: string; label: string; person: BadgePerson };

const STAND_IN: Record<'student' | 'staff', BadgePerson> = {
	student: { externalId: '240318', type: 'student', firstName: 'Avery', lastName: 'Kowalski', building: 'High School', grade: '10', title: null, customFields: { Homeroom: '112' }, photoId: null },
	staff: { externalId: 'S-1042', type: 'staff', firstName: 'Dana', lastName: 'Whitmer', building: 'High School', grade: null, title: 'Science', customFields: {}, photoId: null }
};

const pick = (p: typeof people.$inferSelect): BadgePerson => ({
	externalId: p.externalId, type: p.type, firstName: p.firstName, lastName: p.lastName, building: p.building,
	grade: p.grade, title: p.title, customFields: p.customFields ?? {}, photoId: p.photoId
});

/** Real people to preview templates with: someone with a photo, someone without, and the longest name. */
export async function samplePeople(db: AppDatabase): Promise<Record<'student' | 'staff', Sample[]>> {
	const out = { student: [] as Sample[], staff: [] as Sample[] };
	for (const type of ['student', 'staff'] as const) {
		const active = and(eq(people.type, type), eq(people.active, true));
		const [withPhoto] = await db.select().from(people).where(and(active, isNotNull(people.photoId))).limit(1);
		const [noPhoto] = await db.select().from(people).where(and(active, isNull(people.photoId))).limit(1);
		const [longest] = await db.select().from(people).where(active).orderBy(desc(sql`length(${people.firstName}) + length(${people.lastName})`)).limit(1);
		const seen = new Set<string>();
		for (const [p, why] of [[withPhoto, ''], [noPhoto, ' (no photo)'], [longest, ' (longest name)']] as const) {
			if (!p || seen.has(p.id)) continue;
			seen.add(p.id);
			out[type].push({ key: p.id, label: `${p.firstName} ${p.lastName}${why}`, person: pick(p) });
		}
		if (!out[type].length) out[type].push({ key: 'sample', label: `${STAND_IN[type].firstName} ${STAND_IN[type].lastName} (sample)`, person: STAND_IN[type] });
		const named = await withBuildingNames(db, out[type].map((s) => s.person));
		out[type].forEach((s, i) => (s.person = named[i]));
	}
	return out;
}

import { asc, isNotNull, sql } from 'drizzle-orm';
import type { AppDatabase } from '../db/index.ts';
import { people } from '../db/schema.ts';

/** Every building name on file, sorted. */
export async function knownBuildings(db: AppDatabase): Promise<string[]> {
	const rows = await db
		.selectDistinct({ building: people.building })
		.from(people)
		.where(isNotNull(people.building))
		.orderBy(asc(sql`lower(${people.building})`));
	return rows.map((r) => r.building!);
}

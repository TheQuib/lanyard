import { describe, expect, it } from 'vitest';
import { openSqlite } from './sqlite.ts';
import { people } from './schema.ts';

describe('people IDs', () => {
	it('are unique ignoring case, like everywhere else in the app', async () => {
		const { db } = openSqlite(':memory:', 'drizzle');
		await db.insert(people).values({ externalId: 'S-1042', type: 'staff', firstName: 'A', lastName: 'B' });
		await expect(db.insert(people).values({ externalId: 's-1042', type: 'staff', firstName: 'C', lastName: 'D' })).rejects.toThrow(/UNIQUE/);
	});
});

import { fail } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import { knownBuildings } from '#lib/server/roster/buildings.ts';
import { mappingProblems, parseMapping } from '#lib/roster/mapping.ts';
import { audit, listAudit } from '#lib/server/audit.ts';
import { importMappings } from '#lib/server/db/schema.ts';
import { listFields } from '#lib/server/fields.ts';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { ImportError } from '#lib/server/roster/import.ts';
import { applyImport, previewImport } from '#lib/server/roster/service.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const user = requireRole(locals, 'operator');
	// Operators import photos only; people data is admin-only.
	const { db } = getPlatform();
	const history = (await listAudit(db, { group: 'imports', userId: null, before: null }, 15)).entries;
	if (user.role !== 'admin') return { canImportPeople: false, mappings: [], buildings: [], customFields: [], history };
	const [mappings, buildings, fields] = await Promise.all([
		db.select({ id: importMappings.id, name: importMappings.name, mapping: importMappings.mapping }).from(importMappings).orderBy(asc(importMappings.name)),
		knownBuildings(db),
		listFields(db)
	]);
	return { canImportPeople: true, mappings, buildings, customFields: fields.map((f) => f.name), history };
};

async function readForm(request: Request) {
	const form = await request.formData();
	const csv = String(form.get('csv') ?? '');
	const mapping = parseMapping(String(form.get('mapping') ?? ''));
	const full = form.get('full') === 'on';
	if (!csv.trim()) return { error: 'Choose a CSV file first.' } as const;
	if (!mapping) return { error: "Column choices didn't come through. Try again." } as const;
	const problems = mappingProblems(mapping);
	if (problems.length) return { error: problems[0] } as const;
	return { csv, mapping, full, form } as const;
}

export const actions: Actions = {
	preview: async ({ request, locals }) => {
		requireRole(locals, 'admin');
		const input = await readForm(request);
		if ('error' in input) return fail(400, { error: input.error });
		try {
			return { preview: await previewImport(getPlatform().db, input.csv, input.mapping, input.full) };
		} catch (err) {
			if (err instanceof ImportError) return fail(400, { error: err.message });
			throw err;
		}
	},

	apply: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		const input = await readForm(request);
		if ('error' in input) return fail(400, { error: input.error });
		const platform = getPlatform();
		try {
			const result = await applyImport(platform, input.csv, input.mapping, input.full, { addBuildings: input.form.get('addBuildings') === 'on', user });
			await audit(platform.db, {
				userId: user.id,
				action: 'roster_import',
				details: { ...result, full: input.full, file: String(input.form.get('fileName') ?? '') }
			});
			return { imported: result };
		} catch (err) {
			if (err instanceof ImportError) return fail(400, { error: err.message });
			console.error('Import failed', err);
			return fail(500, { error: "Import didn't finish. Nothing was changed. Try again." });
		}
	},

	saveMapping: async ({ request, locals }) => {
		const user = requireRole(locals, 'admin');
		const form = await request.formData();
		const name = String(form.get('name') ?? '').trim();
		const mapping = parseMapping(String(form.get('mapping') ?? ''));
		if (!name) return fail(400, { mappingError: 'Name the column choices to save them.' });
		if (!mapping) return fail(400, { mappingError: "Column choices didn't come through. Try again." });
		const { db } = getPlatform();
		const [saved] = await db
			.insert(importMappings)
			.values({ name, mapping, updatedBy: user.id })
			.onConflictDoUpdate({ target: importMappings.name, set: { mapping, updatedBy: user.id, updatedAt: new Date() } })
			.returning({ id: importMappings.id });
		return { mappingSaved: name, mappingId: saved.id };
	},

	deleteMapping: async ({ request, locals }) => {
		requireRole(locals, 'admin');
		const id = String((await request.formData()).get('id') ?? '');
		await getPlatform().db.delete(importMappings).where(eq(importMappings.id, id));
		return { mappingDeleted: true };
	}
};

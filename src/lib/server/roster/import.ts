import { parseCsv } from '#lib/roster/csv.ts';
import type { ImportMapping, PersonField, PersonType } from '#lib/roster/mapping.ts';

export const MAX_IMPORT_ROWS = 50_000;

/** One CSV row after mapping. Optional fields are undefined when no column maps to them. */
export interface ImportRecord {
	line: number;
	externalId: string;
	firstName: string;
	lastName: string;
	type: PersonType;
	building?: string | null;
	grade?: string | null;
	title?: string | null;
	custom: Record<string, string>;
}

export interface SkippedRow {
	line: number;
	reason: string;
}

const STUDENT = ['student', 'students', 's', 'stu', 'pupil'];
const STAFF = ['staff', 'teacher', 't', 'employee', 'emp', 'e', 'faculty', 'admin', 'administrator'];

export function parseType(value: string): PersonType | null {
	const v = value.trim().toLowerCase();
	if (STUDENT.includes(v)) return 'student';
	if (STAFF.includes(v)) return 'staff';
	return null;
}

const clean = (v: string | undefined) => (v ?? '').replace(/\s+/g, ' ').trim();

/** "09" → "9"; other grades kept as written. */
export function normalizeGrade(value: string): string {
	const m = /^0+(\d+)$/.exec(value);
	return m ? m[1] : value;
}

/** Turns CSV text into records using the mapping. Bad rows are reported, not fatal. */
export function readImport(
	text: string,
	mapping: ImportMapping
): { headers: string[]; records: ImportRecord[]; skipped: SkippedRow[] } {
	const [headerRow, ...rows] = parseCsv(text);
	if (!headerRow) return { headers: [], records: [], skipped: [] };
	if (rows.length > MAX_IMPORT_ROWS) {
		throw new ImportError(`This file has more than ${MAX_IMPORT_ROWS.toLocaleString()} rows. Split it and import each part.`);
	}

	const headers = headerRow.map((h) => h.trim());
	const index = (field: PersonField) => headers.findIndex((h) => mapping.columns[h] === field);
	const col = {
		externalId: index('externalId'),
		firstName: index('firstName'),
		lastName: index('lastName'),
		type: index('type'),
		building: index('building'),
		grade: index('grade'),
		title: index('title')
	};
	const customCols = headers
		.map((h, i) => [h, i] as const)
		.filter(([h]) => mapping.columns[h] === 'custom');

	const records: ImportRecord[] = [];
	const skipped: SkippedRow[] = [];
	const seen = new Map<string, number>();

	rows.forEach((row, i) => {
		const line = i + 2; // 1-based, after the header
		if (row.every((cell) => cell.trim() === '')) return;
		const get = (c: number) => (c >= 0 ? clean(row[c]) : '');

		const externalId = get(col.externalId);
		const firstName = get(col.firstName);
		const lastName = get(col.lastName);
		if (!externalId) return skipped.push({ line, reason: 'No ID' });
		if (!firstName || !lastName) return skipped.push({ line, reason: 'Missing first or last name' });
		const dupe = seen.get(externalId.toLowerCase());
		if (dupe) return skipped.push({ line, reason: `ID ${externalId} is also on line ${dupe}` });

		let type = mapping.fixedType;
		if (col.type >= 0) {
			const raw = get(col.type);
			type = raw ? parseType(raw) : mapping.fixedType;
			if (!type) return skipped.push({ line, reason: raw ? `"${raw}" isn't student or staff` : 'No student or staff value' });
		}
		if (!type) return skipped.push({ line, reason: 'No student or staff value' });

		seen.set(externalId.toLowerCase(), line);
		const record: ImportRecord = { line, externalId, firstName, lastName, type, custom: {} };
		if (col.building >= 0) record.building = get(col.building) || mapping.fixedBuilding || null;
		else if (mapping.fixedBuilding) record.building = mapping.fixedBuilding;
		if (col.grade >= 0) record.grade = normalizeGrade(get(col.grade)) || null;
		if (col.title >= 0) record.title = get(col.title) || null;
		for (const [header, c] of customCols) record.custom[header] = get(c);
		records.push(record);
	});

	return { headers, records, skipped };
}

export interface FieldMismatch {
	/** The column in the file. */
	column: string;
	field: 'grade' | 'title';
	type: PersonType;
	count: number;
	/** A value from the file, to make the mistake easy to spot. */
	example: string;
}

/** Columns filled in for people who don't normally have that field: titles on students, grades on staff. */
export function fieldMismatches(records: ImportRecord[], mapping: ImportMapping): FieldMismatch[] {
	const out: FieldMismatch[] = [];
	for (const [field, type] of [['title', 'student'], ['grade', 'staff']] as const) {
		const hits = records.filter((r) => r.type === type && r[field]);
		const column = Object.keys(mapping.columns).find((h) => mapping.columns[h] === field);
		if (hits.length && column) out.push({ column, field, type, count: hits.length, example: hits[0][field]! });
	}
	return out;
}

export class ImportError extends Error {}

/** The subset of a stored person the planner needs. */
export interface ExistingPerson {
	id: string;
	externalId: string;
	type: PersonType;
	firstName: string;
	lastName: string;
	building: string | null;
	grade: string | null;
	title: string | null;
	customFields: Record<string, string>;
	active: boolean;
}

export interface PersonChange {
	id: string;
	externalId: string;
	name: string;
	fields: string[];
	set: Partial<Omit<ExistingPerson, 'id' | 'externalId'>>;
}

export interface ImportPlan {
	add: ImportRecord[];
	update: PersonChange[];
	deactivate: { id: string; externalId: string; name: string }[];
	unchanged: number;
	/** Who a full import checks for removal, described for the preview. */
	deactivateScope: { types: PersonType[]; buildings: (string | null)[] } | null;
}

const FIELD_LABELS: Record<string, string> = {
	firstName: 'first name',
	lastName: 'last name',
	type: 'type',
	building: 'building',
	grade: 'grade',
	title: 'title',
	active: 'active again'
};

/**
 * Works out what an import will do. Matching is by ID, ignoring case.
 * A full import marks people inactive only if they share a type and building
 * with someone in the file, so a one-building export never touches other buildings.
 */
export function planImport(
	records: ImportRecord[],
	existing: ExistingPerson[],
	options: { full: boolean }
): ImportPlan {
	const byId = new Map(existing.map((p) => [p.externalId.toLowerCase(), p]));
	const plan: ImportPlan = { add: [], update: [], deactivate: [], unchanged: 0, deactivateScope: null };
	const inFile = new Set<string>();

	for (const r of records) {
		const key = r.externalId.toLowerCase();
		inFile.add(key);
		const current = byId.get(key);
		if (!current) {
			plan.add.push(r);
			continue;
		}
		const set: PersonChange['set'] = {};
		const fields: string[] = [];
		const compare = <K extends 'firstName' | 'lastName' | 'type' | 'building' | 'grade' | 'title'>(k: K) => {
			const next = r[k];
			if (next !== undefined && next !== current[k]) {
				(set as Record<string, unknown>)[k] = next;
				fields.push(FIELD_LABELS[k]);
			}
		};
		(['firstName', 'lastName', 'type', 'building', 'grade', 'title'] as const).forEach(compare);

		const custom = { ...current.customFields };
		let customChanged = false;
		for (const [k, v] of Object.entries(r.custom)) {
			if (v === '' && k in custom) {
				delete custom[k];
				customChanged = true;
			} else if (v !== '' && custom[k] !== v) {
				custom[k] = v;
				customChanged = true;
			}
		}
		if (customChanged) {
			set.customFields = custom;
			fields.push('other fields');
		}
		if (!current.active) {
			set.active = true;
			fields.push(FIELD_LABELS.active);
		}

		if (fields.length) {
			plan.update.push({ id: current.id, externalId: current.externalId, name: `${r.firstName} ${r.lastName}`, fields, set });
		} else {
			plan.unchanged++;
		}
	}

	if (options.full && records.length > 0) {
		const types = [...new Set(records.map((r) => r.type))];
		const buildingKnown = records.some((r) => r.building !== undefined);
		const buildings = buildingKnown ? [...new Set(records.map((r) => r.building ?? null))] : [];
		plan.deactivateScope = { types, buildings };
		for (const p of existing) {
			if (!p.active || inFile.has(p.externalId.toLowerCase())) continue;
			if (!types.includes(p.type)) continue;
			if (buildingKnown && !buildings.includes(p.building)) continue;
			plan.deactivate.push({ id: p.id, externalId: p.externalId, name: `${p.firstName} ${p.lastName}` });
		}
	}

	return plan;
}

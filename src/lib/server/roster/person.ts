import { and, eq, ne, sql } from 'drizzle-orm';
import type { AppDatabase } from '../db/index.ts';
import { people, type Person, type User } from '../db/schema.ts';
import { normalizeGrade } from './import.ts';
import { BuildingError, resolveBuilding } from '../buildings.ts';

export interface PersonInput {
	externalId: string;
	type: 'student' | 'staff';
	firstName: string;
	lastName: string;
	building: string | null;
	grade: string | null;
	title: string | null;
	customFields: Record<string, string>;
	active: boolean;
}

export type PersonFormValues = Omit<PersonInput, 'customFields'> & { custom: { key: string; value: string }[] };

const clean = (v: FormDataEntryValue | null) => String(v ?? '').replace(/\s+/g, ' ').trim();

/** Reads and checks the person form. Errors are keyed by field, in plain words. */
export async function readPersonForm(
	db: AppDatabase,
	form: FormData,
	user: User,
	existingId: string | null
): Promise<{ values: PersonFormValues; errors: Record<string, string>; input: PersonInput | null }> {
	const keys = form.getAll('customKey').map(clean);
	const vals = form.getAll('customValue').map(clean);
	const custom = keys.map((key, i) => ({ key, value: vals[i] ?? '' })).filter((c) => c.key || c.value);
	const type = clean(form.get('type'));
	const values: PersonFormValues = {
		externalId: clean(form.get('externalId')),
		type: type === 'staff' ? 'staff' : 'student',
		firstName: clean(form.get('firstName')),
		lastName: clean(form.get('lastName')),
		building: clean(form.get('building')) || null,
		grade: normalizeGrade(clean(form.get('grade'))) || null,
		title: clean(form.get('title')) || null,
		active: existingId ? form.get('active') === 'on' : true,
		custom
	};

	const errors: Record<string, string> = {};
	try {
		values.building = await resolveBuilding(db, values.building);
	} catch (err) {
		if (!(err instanceof BuildingError)) throw err;
		errors.building = err.message;
	}
	if (!values.externalId) errors.externalId = 'Enter an ID.';
	if (!values.firstName) errors.firstName = 'Enter a first name.';
	if (!values.lastName) errors.lastName = 'Enter a last name.';
	if (type !== 'student' && type !== 'staff') errors.type = 'Pick student or staff.';
	if (!errors.building && user.role === 'operator' && (!values.building || !user.buildings.includes(values.building))) {
		errors.building = 'Pick one of your buildings.';
	}
	const seen = new Set<string>();
	for (const c of custom) {
		if (!c.key) errors.custom = 'Every other field needs a name.';
		else if (seen.has(c.key.toLowerCase())) errors.custom = `“${c.key}” is listed twice.`;
		seen.add(c.key.toLowerCase());
	}

	if (values.externalId && !errors.externalId) {
		const clash = await db
			.select({ firstName: people.firstName, lastName: people.lastName })
			.from(people)
			.where(
				and(
					sql`lower(${people.externalId}) = lower(${values.externalId})`,
					existingId ? ne(people.id, existingId) : undefined
				)
			)
			.limit(1);
		if (clash[0]) errors.externalId = `${clash[0].firstName} ${clash[0].lastName} already has this ID.`;
	}

	const input: PersonInput | null = Object.keys(errors).length
		? null
		: {
				...values,
				customFields: Object.fromEntries(custom.filter((c) => c.value).map((c) => [c.key, c.value]))
			};
	return { values, errors, input };
}

export function toFormValues(p: Person): PersonFormValues {
	return {
		externalId: p.externalId,
		type: p.type,
		firstName: p.firstName,
		lastName: p.lastName,
		building: p.building,
		grade: p.grade,
		title: p.title,
		active: p.active,
		custom: Object.entries(p.customFields).map(([key, value]) => ({ key, value }))
	};
}

/** Names of fields that differ, for the audit log. */
export function changedFields(before: Person, after: PersonInput): string[] {
	const fields = (['externalId', 'type', 'firstName', 'lastName', 'building', 'grade', 'title', 'active'] as const).filter(
		(k) => before[k] !== after[k]
	) as string[];
	if (JSON.stringify(before.customFields) !== JSON.stringify(after.customFields)) fields.push('customFields');
	return fields;
}

export async function getPerson(db: AppDatabase, id: string): Promise<Person | undefined> {
	return (await db.select().from(people).where(eq(people.id, id)).limit(1))[0];
}

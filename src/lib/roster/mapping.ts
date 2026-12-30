/** Shared between the import screen (browser) and the server. */

export const PERSON_FIELDS = {
	externalId: 'ID',
	firstName: 'First name',
	lastName: 'Last name',
	type: 'Student or staff',
	building: 'Building',
	grade: 'Grade',
	title: 'Title / department'
} as const;

export type PersonField = keyof typeof PERSON_FIELDS;
/** 'photo' is the photo file name column in a photographer's data file. */
export type ColumnTarget = PersonField | 'custom' | 'photo' | 'ignore';
export type PersonType = 'student' | 'staff';

export interface ImportMapping {
	/** CSV header → where its values go. */
	columns: Record<string, ColumnTarget>;
	/** Used when no column is mapped to type. */
	fixedType: PersonType | null;
	/** Used when no column is mapped to building. */
	fixedBuilding: string | null;
}

export const REQUIRED_FIELDS: PersonField[] = ['externalId', 'firstName', 'lastName'];

const ALIASES: Record<PersonField, string[]> = {
	externalId: ['id', 'studentid', 'staffid', 'employeeid', 'empid', 'personid', 'studentnumber', 'idnumber', 'localid', 'stateid', 'number'],
	firstName: ['firstname', 'first', 'fname', 'givenname', 'preferredfirstname'],
	lastName: ['lastname', 'last', 'lname', 'surname', 'familyname'],
	type: ['type', 'persontype', 'role', 'usertype', 'category', 'studentorstaff'],
	building: ['building', 'school', 'schoolname', 'campus', 'location', 'site', 'buildingname'],
	grade: ['grade', 'gradelevel', 'grd', 'gr', 'yearlevel'],
	title: ['title', 'jobtitle', 'position', 'department', 'dept', 'titledepartment']
};

const PHOTO_ALIASES = ['photo', 'photofile', 'photofilename', 'image', 'imagefile', 'imagename', 'filename', 'file', 'picture', 'jpg', 'photoname'];

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Guesses a mapping from header names. Columns named like an existing custom field go to it;
 * other unrecognised columns are ignored.
 */
export function suggestMapping(headers: string[], customFields: string[] = []): ImportMapping {
	const custom = new Set(customFields.map((f) => f.toLowerCase()));
	const columns: Record<string, ColumnTarget> = {};
	const used = new Set<PersonField>();
	for (const header of headers) {
		const key = squash(header);
		const field = (Object.keys(ALIASES) as PersonField[]).find(
			(f) => !used.has(f) && ALIASES[f].includes(key)
		);
		const photo = !field && !Object.values(columns).includes('photo') && PHOTO_ALIASES.includes(key);
		columns[header] = field ?? (photo ? 'photo' : custom.has(header.trim().toLowerCase()) ? 'custom' : 'ignore');
		if (field) used.add(field);
	}
	return { columns, fixedType: null, fixedBuilding: null };
}

/** Applies a saved mapping to a file's headers. Headers the mapping doesn't know are ignored. */
export function applySavedMapping(saved: ImportMapping, headers: string[]): ImportMapping {
	const columns: Record<string, ColumnTarget> = {};
	for (const h of headers) columns[h] = saved.columns[h] ?? 'ignore';
	return { columns, fixedType: saved.fixedType, fixedBuilding: saved.fixedBuilding };
}

/** Problems that block a preview, in plain words. Empty when the mapping is usable. */
export function mappingProblems(mapping: ImportMapping): string[] {
	const targets = Object.values(mapping.columns);
	const problems: string[] = [];
	for (const field of REQUIRED_FIELDS) {
		if (!targets.includes(field)) problems.push(`Pick a column for ${PERSON_FIELDS[field]}.`);
	}
	if (!targets.includes('type') && !mapping.fixedType) {
		problems.push('Pick a column for Student or staff, or choose one for everyone.');
	}
	if (targets.filter((t) => t === 'photo').length > 1) problems.push('Only one column can be the photo file name.');
	for (const field of Object.keys(PERSON_FIELDS) as PersonField[]) {
		if (targets.filter((t) => t === field).length > 1) {
			problems.push(`Only one column can be ${PERSON_FIELDS[field]}.`);
		}
	}
	return problems;
}

const TARGETS = new Set<string>([...Object.keys(PERSON_FIELDS), 'custom', 'photo', 'ignore']);

/** Validates a mapping sent from the browser. Returns null if it isn't one. */
export function parseMapping(json: string): ImportMapping | null {
	try {
		const v = JSON.parse(json) as Partial<ImportMapping>;
		if (!v || typeof v !== 'object' || !v.columns || typeof v.columns !== 'object') return null;
		const columns: Record<string, ColumnTarget> = {};
		for (const [k, t] of Object.entries(v.columns)) {
			if (typeof t !== 'string' || !TARGETS.has(t)) return null;
			columns[k] = t as ColumnTarget;
		}
		const fixedType = v.fixedType === 'student' || v.fixedType === 'staff' ? v.fixedType : null;
		const fixedBuilding = typeof v.fixedBuilding === 'string' && v.fixedBuilding.trim() ? v.fixedBuilding.trim() : null;
		return { columns, fixedType, fixedBuilding };
	} catch {
		return null;
	}
}

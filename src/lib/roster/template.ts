import { PERSON_FIELDS, type PersonField } from './mapping.ts';

export interface TemplateColumn {
	header: string;
	target: PersonField | 'photo';
	required: boolean;
	example: string;
	note?: string;
}

/**
 * Columns in the downloadable import template. Every header must be one suggestMapping recognises.
 * ID isn't first on purpose: Excel mistakes a CSV that starts with "ID" for a SYLK file and warns.
 */
export const TEMPLATE_COLUMNS: TemplateColumn[] = [
	{ header: PERSON_FIELDS.firstName, target: 'firstName', required: true, example: 'Maya' },
	{ header: PERSON_FIELDS.lastName, target: 'lastName', required: true, example: 'Torres' },
	{ header: PERSON_FIELDS.externalId, target: 'externalId', required: true, example: '240318', note: 'Different for every person' },
	{ header: 'Type', target: 'type', required: true, example: 'student', note: 'student or staff' },
	{ header: PERSON_FIELDS.building, target: 'building', required: false, example: 'JSHS', note: 'Name, short name or abbreviation' },
	{ header: PERSON_FIELDS.grade, target: 'grade', required: false, example: '9', note: 'Students' },
	{ header: 'Title', target: 'title', required: false, example: '', note: 'Staff title or department' },
	{ header: 'Photo file name', target: 'photo', required: false, example: 'IMG_0412.JPG', note: 'Only if photos aren’t named by ID' }
];

const cell = (v: string) => (/[",;\t\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Header row only: a sample person left in the file would be imported as a real one. */
export function importTemplateCsv(customFields: string[]): string {
	const headers = TEMPLATE_COLUMNS.map((c) => c.header);
	const seen = new Set(headers.map((h) => h.toLowerCase()));
	for (const name of customFields) {
		if (seen.has(name.toLowerCase())) continue; // repeated headers can't be imported
		seen.add(name.toLowerCase());
		headers.push(name);
	}
	// The BOM makes Excel read accented field names as UTF-8.
	return '\ufeff' + headers.map(cell).join(',') + '\r\n';
}

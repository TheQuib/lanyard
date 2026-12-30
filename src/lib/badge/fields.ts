import { FIELD_KEYS, type BadgeData, type FieldKey } from './types.ts';

/** The text a field shows for a person. Unknown fields show nothing. */
export function fieldValue(data: BadgeData, key: FieldKey | string): string {
	if (key.startsWith('custom:')) return data.customFields[key.slice(7)] ?? '';
	switch (key) {
		case 'firstName':
			return data.firstName;
		case 'lastName':
			return data.lastName;
		case 'fullName':
			return `${data.firstName} ${data.lastName}`;
		case 'externalId':
			return data.externalId;
		case 'typeLabel':
			return data.type === 'student' ? 'Student' : 'Staff';
		case 'grade':
			return data.grade ?? '';
		case 'title':
			return data.title ?? '';
		case 'roleLine':
			return data.type === 'student'
				? ['Student', data.grade ? `Grade ${data.grade}` : null].filter(Boolean).join(' · ')
				: ['Staff', data.title].filter(Boolean).join(' · ');
		case 'building':
			return data.building ?? '';
		case 'buildingShort':
			return data.buildingShort ?? '';
		case 'buildingAbbr':
			return data.buildingAbbr ?? '';
		case 'organization':
			return data.organization;
		case 'organizationShort':
			return data.organizationShort;
		case 'schoolYear':
			return data.schoolYear;
		default:
			return '';
	}
}

const TOKEN = /\{([A-Za-z]+(?::[^}]+)?)\}/g;
const isKnown = (key: string) => (key.startsWith('custom:') ? key.length > 7 : key in FIELD_KEYS);

/** Placeholders in `text` that aren't fields, e.g. a typo like {frstName}. */
export function unknownTokens(text: string): string[] {
	return [...new Set([...text.matchAll(TOKEN)].map((m) => m[1]).filter((k) => !isKnown(k)))];
}

/**
 * Fills a format such as "Grade {grade} · {buildingAbbr}".
 * - `{fieldKey}` is replaced by the person's value. Unknown keys are left as typed so mistakes show.
 * - `[ … ]` is an optional part: it disappears if any field inside it is blank,
 *   so "{firstName}[ · Grade {grade}]" is just the name for staff. Type `\[` or `\]` for a real bracket.
 * - Runs of spaces left by blank fields are squeezed to one, and the ends trimmed.
 */
export function fillTokens(text: string, data: BadgeData): string {
	const OPEN = '\u0001', CLOSE = '\u0002';
	const fill = (s: string, onBlank?: () => void) =>
		s.replace(TOKEN, (whole, key: string) => {
			if (!isKnown(key)) return whole;
			const v = fieldValue(data, key);
			if (!v.trim()) onBlank?.();
			return v;
		});
	let out = text.replace(/\\\[/g, OPEN).replace(/\\\]/g, CLOSE);
	out = out.replace(/\[([^[\]]*)\]/g, (_, inner: string) => {
		let blank = false;
		const filled = fill(inner, () => (blank = true));
		return blank ? '' : filled;
	});
	out = fill(out).replaceAll(OPEN, '[').replaceAll(CLOSE, ']');
	return out.replace(/[ \t]{2,}/g, ' ').trim();
}

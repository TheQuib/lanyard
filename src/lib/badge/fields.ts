import type { BadgeData, FieldKey } from './types.ts';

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
		case 'schoolYear':
			return data.schoolYear;
		default:
			return '';
	}
}

/** Fills `{fieldKey}` tokens. Unknown tokens are left as typed so mistakes are visible. */
export function fillTokens(text: string, data: BadgeData): string {
	return text.replace(/\{([A-Za-z]+(?::[^}]+)?)\}/g, (whole, key: string) => {
		const known = key.startsWith('custom:') || ['firstName', 'lastName', 'fullName', 'externalId', 'typeLabel', 'grade', 'title', 'roleLine', 'building', 'schoolYear'].includes(key);
		return known ? fieldValue(data, key) : whole;
	});
}

import { schoolYear } from '#lib/config.ts';
import type { BadgeData } from './types.ts';

/** The person fields a badge needs. */
export interface BadgePerson {
	externalId: string;
	type: 'student' | 'staff';
	firstName: string;
	lastName: string;
	building: string | null;
	grade: string | null;
	title: string | null;
	customFields: Record<string, string>;
	photoId: string | null;
}

export function toBadgeData(p: BadgePerson, now = new Date()): BadgeData {
	return {
		externalId: p.externalId,
		type: p.type,
		firstName: p.firstName,
		lastName: p.lastName,
		building: p.building,
		grade: p.grade,
		title: p.title,
		customFields: p.customFields ?? {},
		schoolYear: schoolYear(now),
		photoUrl: p.photoId ? `/photos/file/${p.photoId}` : null
	};
}

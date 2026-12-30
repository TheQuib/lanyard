/** Product name shown in the UI. Change it here only. */
export const APP_NAME = 'Lanyard';

/** Who the badges are for. Admins change it under Admin → Organization. */
export interface Organization {
	name: string;
	/** Never blank: falls back to the name. */
	shortName: string;
}

/** Used until an admin saves their own. */
export const DEFAULT_ORGANIZATION: Organization = {
	name: 'Jersey Shore Area School District',
	shortName: 'Jersey Shore'
};

/** Fixed text on the starting badge templates. After that, it's edited in the designer. */
export const DISTRICT = {
	mark: 'JS',
	/** Badge header: the organization's short name in caps over this line. */
	tagline: 'Area School District'
} as const;

/** Return-to details for badge backs. Edit the default templates or these values. */
export const DISTRICT_CONTACT = {
	address: '[District address]',
	phone: '[Main phone]'
} as const;

/** School year label, e.g. "2026–27". Rolls over on July 1. */
export function schoolYear(now = new Date()): string {
	const start = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
	return `${start}–${String((start + 1) % 100).padStart(2, '0')}`;
}

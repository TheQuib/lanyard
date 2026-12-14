/** Product name shown in the UI. Change it here only. */
export const APP_NAME = 'Lanyard';

/** District details used on badges and in the header. Editable in settings later. */
export const DISTRICT = {
	name: 'Jersey Shore Area School District',
	shortName: 'Jersey Shore',
	mark: 'JS',
	/** Badge header: short name in caps over this line. */
	tagline: 'Area School District',
	/** Name split over two lines on the badge back. */
	nameLines: ['Jersey Shore Area', 'School District']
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

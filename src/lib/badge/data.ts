import { schoolYear, type Organization } from '#lib/config.ts';
import type { BadgeData } from './types.ts';
import { buildingVariants } from '#lib/buildings.ts';

/** The person fields a badge needs. */
export interface BadgePerson {
	externalId: string;
	type: 'student' | 'staff';
	firstName: string;
	lastName: string;
	building: string | null;
	/** From the building list, when the loader looked it up (see withBuildingNames). */
	buildingShort?: string | null;
	buildingAbbr?: string | null;
	grade: string | null;
	title: string | null;
	customFields: Record<string, string>;
	photoId: string | null;
}

/** A made-up person saved with a template for previews. Type comes from the template; no photo. */
export type PreviewPerson = Omit<BadgePerson, 'type' | 'photoId' | 'buildingShort' | 'buildingAbbr'>;

const clip = (v: unknown, max = 80) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Cleans preview data sent from the designer. Returns null when nothing is filled in. */
export function parsePreviewPerson(v: unknown): PreviewPerson | null {
	if (!v || typeof v !== 'object') return null;
	const o = v as Record<string, unknown>;
	const custom: Record<string, string> = {};
	if (o.customFields && typeof o.customFields === 'object') {
		for (const [k, val] of Object.entries(o.customFields as Record<string, unknown>).slice(0, 50)) {
			const key = clip(k, 40), value = clip(val);
			if (key && value) custom[key] = value;
		}
	}
	const p: PreviewPerson = {
		externalId: clip(o.externalId, 40),
		firstName: clip(o.firstName),
		lastName: clip(o.lastName),
		building: clip(o.building) || null,
		grade: clip(o.grade, 10) || null,
		title: clip(o.title) || null,
		customFields: custom
	};
	const empty = !p.externalId && !p.firstName && !p.lastName && !p.building && !p.grade && !p.title && !Object.keys(custom).length;
	return empty ? null : p;
}

export function toBadgeData(p: BadgePerson, org: Organization, now = new Date()): BadgeData {
	const names = buildingVariants(p.building ? { name: p.building, shortName: p.buildingShort ?? null, abbreviation: p.buildingAbbr ?? null } : null, null);
	return {
		buildingShort: names.short,
		buildingAbbr: names.abbr,
		externalId: p.externalId,
		type: p.type,
		firstName: p.firstName,
		lastName: p.lastName,
		building: p.building,
		grade: p.grade,
		title: p.title,
		customFields: p.customFields ?? {},
		organization: org.name,
		organizationShort: org.shortName,
		schoolYear: schoolYear(now),
		photoUrl: p.photoId ? `/photos/file/${p.photoId}` : null
	};
}

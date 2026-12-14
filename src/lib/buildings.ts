export const BUILDING_COOKIE = 'lanyard_building';
export const ALL_BUILDINGS = 'All buildings';

/** A building as the app and badges see it. */
export interface BuildingInfo {
	name: string;
	shortName: string | null;
	abbreviation: string | null;
}

/** Short name and abbreviation with fallbacks, so a badge never shows a blank where the name would fit. */
export function buildingVariants(b: BuildingInfo | null | undefined, name: string | null): { short: string; abbr: string } {
	const full = b?.name ?? name ?? '';
	const short = b?.shortName || full;
	return { short, abbr: b?.abbreviation || short };
}

/**
 * Finds the building a typed value means: its name, short name or abbreviation,
 * ignoring case and extra spaces. Returns undefined when nothing matches.
 */
export function matchBuilding<B extends BuildingInfo>(list: B[], raw: string): B | undefined {
	const v = raw.replace(/\s+/g, ' ').trim().toLowerCase();
	if (!v) return undefined;
	return (
		list.find((b) => b.name.toLowerCase() === v) ??
		list.find((b) => b.shortName?.toLowerCase() === v) ??
		list.find((b) => b.abbreviation?.toLowerCase() === v)
	);
}

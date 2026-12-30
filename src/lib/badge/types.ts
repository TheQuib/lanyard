/**
 * Badge templates. All positions and sizes are in inches on a CR80 card
 * (2.125 × 3.375 in portrait, 3.375 × 2.125 in landscape). Font sizes are in points.
 */

export const CARD = { short: 2.125, long: 3.375 } as const;
export type Orientation = 'portrait' | 'landscape';

export function cardSize(orientation: Orientation): { width: number; height: number } {
	return orientation === 'portrait'
		? { width: CARD.short, height: CARD.long }
		: { width: CARD.long, height: CARD.short };
}

/** Values a field element or `{token}` in text can show. */
export const FIELD_KEYS = {
	firstName: 'First name',
	lastName: 'Last name',
	fullName: 'Full name',
	externalId: 'ID',
	typeLabel: 'Student or staff',
	grade: 'Grade',
	title: 'Title / department',
	roleLine: 'Role line (Student · Grade 10 or Staff · Title)',
	building: 'Building',
	buildingShort: 'Building short name',
	buildingAbbr: 'Building abbreviation',
	organization: 'Organization',
	organizationShort: 'Organization short name',
	schoolYear: 'School year'
} as const;
export type FieldKey = keyof typeof FIELD_KEYS | `custom:${string}`;

export const FONTS = ['Inter', 'Arial', 'Georgia', 'Courier New'] as const;
export type FontFamily = (typeof FONTS)[number];

export interface TextStyle {
	font: FontFamily;
	/** Points. */
	size: number;
	weight: 400 | 500 | 600 | 700 | 800;
	color: string;
	align: 'left' | 'center' | 'right';
	/** Extra space between letters, in em. */
	letterSpacing: number;
	uppercase: boolean;
	/** Shrink the font (down to half size) so long values fit the box width. */
	shrink: boolean;
	/**
	 * Quarter turns clockwise. At 90 and 270 the text runs along the box's height,
	 * so a tall thin box holds vertical text. Missing means 0.
	 */
	rotate?: Rotation;
}

export const ROTATIONS = [0, 90, 180, 270] as const;
export type Rotation = (typeof ROTATIONS)[number];

interface Box {
	id: string;
	/** Name shown in the designer's layer list. */
	name?: string;
	x: number;
	y: number;
	w: number;
	h: number;
}

/** Fixed text. `{fieldKey}` tokens are filled in, e.g. "Valid for {schoolYear}". */
export interface TextElement extends Box {
	type: 'text';
	text: string;
	style: TextStyle;
}

export interface FieldElement extends Box {
	type: 'field';
	field: FieldKey;
	/**
	 * Pro mode: text with placeholders, e.g. "Grade {grade} · {buildingAbbr}", shown instead of
	 * the single field. See fillTokens for the rules.
	 */
	format?: string;
	style: TextStyle;
}

export const BORDER_STYLES = ['solid', 'dashed', 'dotted', 'double'] as const;

/** A frame drawn just inside the photo's box. */
export interface PhotoBorder {
	style: (typeof BORDER_STYLES)[number];
	color: string;
	/** Points. */
	width: number;
	/** Space between the border and the photo, points. The photo shrinks to make room. */
	gap: number;
}

export interface PhotoElement extends Box {
	type: 'photo';
	/** Corner radius, inches. */
	radius: number;
	border?: PhotoBorder;
}

export interface ImageElement extends Box {
	type: 'image';
	/** data: URL or same-site URL. */
	src: string;
	fit: 'contain' | 'cover';
	radius: number;
}

export interface BarcodeElement extends Box {
	type: 'barcode';
	symbology: 'code128' | 'code39';
	field: FieldKey;
	color: string;
}

export interface QrElement extends Box {
	type: 'qr';
	/** Text to encode; `{fieldKey}` tokens are filled in. */
	content: string;
	color: string;
}

export interface RectElement extends Box {
	type: 'rect';
	fill: string | null;
	stroke: string | null;
	/** Points. */
	strokeWidth: number;
	radius: number;
}

/** Straight line from the box's top-left to bottom-right corner (use h = 0 for horizontal). */
export interface LineElement extends Box {
	type: 'line';
	stroke: string;
	strokeWidth: number;
}

export type BadgeElement =
	| TextElement
	| FieldElement
	| PhotoElement
	| ImageElement
	| BarcodeElement
	| QrElement
	| RectElement
	| LineElement;

export interface BadgeSide {
	background: string;
	elements: BadgeElement[];
}

export interface BadgeTemplate {
	orientation: Orientation;
	front: BadgeSide;
	back: BadgeSide | null;
}

/** What a badge is drawn from. */
export interface BadgeData {
	externalId: string;
	type: 'student' | 'staff';
	firstName: string;
	lastName: string;
	building: string | null;
	/** The building's short name; falls back to the name. */
	buildingShort: string;
	/** The building's abbreviation; falls back to the short name, then the name. */
	buildingAbbr: string;
	grade: string | null;
	title: string | null;
	customFields: Record<string, string>;
	organization: string;
	/** The organization's short name; falls back to the name. */
	organizationShort: string;
	schoolYear: string;
	/** URL of the current photo, or null. */
	photoUrl: string | null;
}

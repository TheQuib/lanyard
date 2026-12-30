import { describe, expect, it } from 'vitest';
import { DEFAULT_ORGANIZATION, schoolYear } from '#lib/config.ts';
import { calibrationTemplate } from './calibration.ts';
import { bwipCodes } from './codes.ts';
import { toBadgeData } from './data.ts';
import { defaultTemplateFor, defaultTemplates } from './defaults.ts';
import { fieldValue, fillTokens } from './fields.ts';
import { DEFAULT_PRINT_SETTINGS, placement } from './print-settings.ts';
import { approximateMeasure, layoutText, renderSide } from './render.ts';
import type { PhotoBorder, TextStyle } from './types.ts';

const student = toBadgeData({
	externalId: '240318', type: 'student', firstName: 'Avery', lastName: 'Kowalski', building: 'High School',
	grade: '10', title: null, customFields: { Homeroom: '112' }, photoId: 'ph1'
}, DEFAULT_ORGANIZATION, new Date('2026-09-01'));

describe('fields', () => {
	it('fills values and tokens', () => {
		expect(fieldValue(student, 'roleLine')).toBe('Student · Grade 10');
		expect(fieldValue(student, 'custom:Homeroom')).toBe('112');
		expect(fillTokens('Valid for {schoolYear}', student)).toBe('Valid for 2026–27');
		expect(fillTokens('{nope} {fullName}', student)).toBe('{nope} Avery Kowalski');
		expect(fieldValue({ ...student, type: 'staff', title: 'Science' }, 'roleLine')).toBe('Staff · Science');
		expect(fieldValue({ ...student, title: '2029' }, 'title')).toBe('2029');
	});
	it('rolls the school year over on July 1', () => {
		expect(schoolYear(new Date(2027, 5, 30))).toBe('2026–27');
		expect(schoolYear(new Date(2027, 6, 1))).toBe('2027–28');
		expect(schoolYear(new Date(2099, 7, 1))).toBe('2099–00');
	});
});

describe('layoutText', () => {
	const style: TextStyle = { font: 'Inter', size: 12, weight: 400, color: '#000', align: 'center', letterSpacing: 0, uppercase: false, shrink: true };
	const measure = (t: string, _s: TextStyle, size: number) => t.length * size * 0.5;
	it('keeps the size when it fits', () => expect(layoutText('Bell', style, 200, measure)).toEqual({ size: 16, squeeze: false }));
	it('shrinks long text to fit', () => {
		const { size, squeeze } = layoutText('Wolfeschlegelsteinhausen', style, 120, measure);
		expect(size).toBeCloseTo(10, 5);
		expect(squeeze).toBe(false);
	});
	it('stops at half size, then squeezes', () => expect(layoutText('x'.repeat(100), style, 100, measure)).toEqual({ size: 8, squeeze: true }));
	it('squeezes without shrinking when shrink is off', () => expect(layoutText('x'.repeat(100), { ...style, shrink: false }, 100, measure).squeeze).toBe(true));
});

describe('renderSide', () => {
	const t = defaultTemplateFor('student');
	it('draws a CR80 portrait badge in inches', () => {
		const svg = renderSide(t.front, t.orientation, student, { codes: bwipCodes });
		expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 204 324" width="2.125in" height="3.375in"/);
		expect(svg).toContain('>Kowalski</text>');
		expect(svg).toContain('>Student · Grade 10</text>');
		expect(svg).toContain('href="/photos/file/ph1"');
		expect(svg).toContain('>2026–27</text>');
		expect((svg.match(/<svg/g) ?? []).length).toBe(2); // badge + barcode
	});
	it('shows the organization on the starting templates', () => {
		const data = { ...student, organization: 'Pine Creek Schools', organizationShort: 'Pine Creek' };
		expect(renderSide(t.front, t.orientation, data)).toContain('>PINE CREEK</text>');
		expect(renderSide(t.back!, t.orientation, data)).toContain('>Pine Creek Schools</text>');
	});
	it('puts a QR code and building on the back', () => {
		const svg = renderSide(t.back!, t.orientation, student, { codes: bwipCodes });
		expect(svg).toContain('>High School</text>');
		expect(svg).toContain('preserveAspectRatio="xMidYMid meet"');
	});
	it('draws photo borders inside the photo box', () => {
		const draw = (border: PhotoBorder, data = student) =>
			renderSide({ background: '#ffffff', elements: [{ id: 'p', type: 'photo', x: 0, y: 0, w: 1, h: 1.25, radius: 0, border }] }, 'portrait', data);
		const border: PhotoBorder = { style: 'solid', color: '#d38229', width: 3, gap: 0 }; // 3 pt = 4 px
		const solid = draw(border);
		expect(solid).toContain('<rect x="2" y="2" width="92" height="116" rx="0" ry="0" fill="none" stroke="#d38229" stroke-width="4"/>');
		expect(solid).toMatch(/<image [^>]*width="96" height="120"/);
		expect(draw({ ...border, gap: 3 })).toMatch(/<image [^>]*x="8" y="8" width="80" height="104"/);
		expect(draw({ ...border, style: 'double' }).match(/stroke="#d38229"/g)).toHaveLength(2);
		expect(draw({ ...border, style: 'dashed' })).toContain('pathLength="105" stroke-dasharray="3 2"');
		expect(draw(border, { ...student, photoUrl: null })).not.toContain('#d38229');
	});
	it('escapes text', () => {
		const svg = renderSide(t.front, t.orientation, { ...student, lastName: '<O\'Brien & "Co">' }, {});
		expect(svg).toContain('&lt;O&#39;Brien &amp; &quot;Co&quot;&gt;');
		expect(svg).not.toContain('<O\'Brien');
	});
	it('shows placeholders only in preview', () => {
		const none = { ...student, photoUrl: null };
		expect(renderSide(t.front, t.orientation, none, { placeholders: true })).toContain('Photo needed');
		expect(renderSide(t.front, t.orientation, none, {})).not.toContain('Photo needed');
	});
	it('rejects unsafe colours', () => {
		const svg = renderSide({ background: 'red" onload="x', elements: [] }, 'portrait', student);
		expect(svg).not.toContain('onload');
	});
	it('squeezes long names with the approximate measure', () => {
		const svg = renderSide(t.front, t.orientation, { ...student, lastName: 'Wolfeschlegelsteinhausenbergerdorff-Montgomery' }, { measure: approximateMeasure });
		expect(svg).toContain('lengthAdjust="spacingAndGlyphs"');
	});
	it('ships student and staff templates', () => {
		expect(defaultTemplates().map((d) => d.personType)).toEqual(['student', 'staff']);
	});
});

describe('codes', () => {
	it('encodes barcodes and QR codes', () => {
		expect(bwipCodes('code128', '240318', '#1b1b1d')).toMatch(/^<svg viewBox/);
		expect(bwipCodes('qrcode', '240318', '#000000')).toMatch(/^<svg viewBox="0 0 \d+ \d+"/);
	});
	it('returns null for values the symbology cannot hold', () => {
		expect(bwipCodes('code39', 'lower-case é', '#000')).toBeNull();
	});
});

describe('print placement', () => {
	it('rotates portrait badges onto a landscape page', () => {
		const p = placement('portrait', DEFAULT_PRINT_SETTINGS, false);
		expect(p.page).toEqual({ width: 3.375, height: 2.125 });
		expect(p.style).toContain('rotate(90deg)');
		expect(p.style).toContain('left:0.625in;top:-0.625in');
	});
	it('matches the badge and flips backs when asked', () => {
		const s = { ...DEFAULT_PRINT_SETTINGS, page: 'match' as const, flipBack: true, offsetX: 0.5, offsetY: -1 };
		expect(placement('portrait', s, false).style).toContain('translate(0.5mm,-1mm) rotate(0deg)');
		expect(placement('portrait', s, true).style).toContain('rotate(180deg)');
	});
	it('builds a calibration badge for either orientation', () => {
		expect(calibrationTemplate('landscape').front.elements.length).toBeGreaterThan(50);
		expect(renderSide(calibrationTemplate('portrait').front, 'portrait', student)).toContain('Lanyard alignment test · front');
	});
});

import { fillTokens as fill, unknownTokens } from './fields.ts';
import type { BadgeData as Data } from './types.ts';

describe('placeholders (pro mode)', () => {
	const base: Data = {
		externalId: '240318', type: 'student', firstName: 'Avery', lastName: 'Kowalski', building: 'Jersey Shore Area High School',
		buildingShort: 'Jersey Shore HS', buildingAbbr: 'JSHS', grade: '10', title: null, customFields: { Bus: '7' }, organization: 'Jersey Shore Area School District', organizationShort: 'Jersey Shore', schoolYear: '2026–27', photoUrl: null
	};
	it('mixes text and fields', () => {
		expect(fill('Grade {grade} · {buildingAbbr}', base)).toBe('Grade 10 · JSHS');
		expect(fill('Bus {custom:Bus} — {buildingShort}', base)).toBe('Bus 7 — Jersey Shore HS');
	});
	it('drops optional parts whose fields are blank', () => {
		expect(fill('{lastName}[, Grade {grade}]', base)).toBe('Kowalski, Grade 10');
		expect(fill('{lastName}[, Grade {grade}]', { ...base, grade: null })).toBe('Kowalski');
		expect(fill('[Bus {custom:Bus}] [Locker {custom:Locker}]', base)).toBe('Bus 7');
	});
	it('squeezes leftover spaces and keeps escaped brackets', () => {
		expect(fill('{firstName}  {title}  {lastName}', base)).toBe('Avery Kowalski');
		expect(fill('\\[{externalId}\\]', base)).toBe('[240318]');
	});
	it('leaves unknown placeholders visible and reports them', () => {
		expect(fill('Hi {frstName}', base)).toBe('Hi {frstName}');
		expect(unknownTokens('{frstName} {grade} {custom:Bus} {nope}')).toEqual(['frstName', 'nope']);
	});
});

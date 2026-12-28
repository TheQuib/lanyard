import { describe, expect, it } from 'vitest';
import { applySavedMapping, mappingProblems, PERSON_FIELDS, suggestMapping } from './mapping.ts';

describe('suggestMapping', () => {
	it('recognises common SIS headers', () => {
		const m = suggestMapping(['Student ID', 'First Name', 'Last_Name', 'Grade Level', 'School', 'Locker']);
		expect(m.columns).toEqual({
			'Student ID': 'externalId',
			'First Name': 'firstName',
			Last_Name: 'lastName',
			'Grade Level': 'grade',
			School: 'building',
			Locker: 'ignore'
		});
	});
	it("recognises the app's own labels", () => {
		const m = suggestMapping(Object.values(PERSON_FIELDS));
		expect(Object.values(m.columns)).toEqual(Object.keys(PERSON_FIELDS));
	});
	it('sends columns named like a custom field to it, ignoring case', () => {
		const m = suggestMapping(['ID', 'HOMEROOM', 'Locker'], ['Homeroom']);
		expect(m.columns).toEqual({ ID: 'externalId', HOMEROOM: 'custom', Locker: 'ignore' });
	});
	it('maps each field once', () => {
		const m = suggestMapping(['ID', 'Student ID']);
		expect(Object.values(m.columns).filter((t) => t === 'externalId')).toHaveLength(1);
	});
});

describe('mappingProblems', () => {
	it('requires ID, names and a type source', () => {
		const m = suggestMapping(['ID', 'First', 'Last']);
		expect(mappingProblems(m)).toEqual(['Pick a column for Student or staff, or choose one for everyone.']);
		expect(mappingProblems({ ...m, fixedType: 'student' })).toEqual([]);
		expect(mappingProblems({ columns: {}, fixedType: 'staff', fixedBuilding: null })).toHaveLength(3);
	});
	it('rejects duplicate targets', () => {
		const problems = mappingProblems({ columns: { A: 'externalId', B: 'externalId', F: 'firstName', L: 'lastName' }, fixedType: 'staff', fixedBuilding: null });
		expect(problems).toEqual(['Only one column can be ID.']);
	});
});

it('applySavedMapping ignores unknown headers', () => {
	const saved = { columns: { ID: 'externalId' as const, Gone: 'grade' as const }, fixedType: 'student' as const, fixedBuilding: 'High School' };
	expect(applySavedMapping(saved, ['ID', 'New'])).toEqual({ columns: { ID: 'externalId', New: 'ignore' }, fixedType: 'student', fixedBuilding: 'High School' });
});

describe('photo file name column', () => {
	it('is recognised from vendor headers, once', () => {
		const m = suggestMapping(['Student ID', 'First', 'Last', 'Image File', 'Photo']);
		expect(m.columns['Image File']).toBe('photo');
		expect(m.columns['Photo']).toBe('ignore');
	});
});

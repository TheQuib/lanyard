import { describe, expect, it } from 'vitest';
import type { ImportMapping } from '#lib/roster/mapping.ts';
import { fieldMismatches, planImport, readImport, type ExistingPerson } from './import.ts';

const mapping: ImportMapping = {
	columns: { ID: 'externalId', First: 'firstName', Last: 'lastName', Type: 'type', School: 'building', Grade: 'grade', Locker: 'custom', Junk: 'ignore' },
	fixedType: null,
	fixedBuilding: null
};

const csv = (rows: string[]) => ['ID,First,Last,Type,School,Grade,Locker,Junk', ...rows].join('\n');

describe('readImport', () => {
	it('maps, trims and normalises', () => {
		const { records, skipped } = readImport(csv(['  101 , Avery ,Kowalski,S,High School,09,A12,x']), mapping);
		expect(skipped).toEqual([]);
		expect(records[0]).toMatchObject({ line: 2, externalId: '101', firstName: 'Avery', type: 'student', building: 'High School', grade: '9', custom: { Locker: 'A12' } });
	});
	it('reports bad rows with line numbers', () => {
		const { records, skipped } = readImport(
			csv(['101,A,B,student,HS,9,,', ',A,B,student,HS,9,,', '102,,B,student,HS,9,,', '103,A,B,alien,HS,9,,', '101,C,D,staff,HS,,,']),
			mapping
		);
		expect(records.map((r) => r.externalId)).toEqual(['101']);
		expect(skipped).toEqual([
			{ line: 3, reason: 'No ID' },
			{ line: 4, reason: 'Missing first or last name' },
			{ line: 5, reason: '"alien" isn\'t student or staff' },
			{ line: 6, reason: 'ID 101 is also on line 2' }
		]);
	});
	it('uses fixed type and building when no column is mapped', () => {
		const m: ImportMapping = { columns: { ID: 'externalId', F: 'firstName', L: 'lastName' }, fixedType: 'staff', fixedBuilding: 'Middle School' };
		const { records } = readImport('ID,F,L\n7,Dana,Whitmer', m);
		expect(records[0]).toMatchObject({ type: 'staff', building: 'Middle School' });
		expect(records[0].grade).toBeUndefined();
	});
});

describe('fieldMismatches', () => {
	const m: ImportMapping = { columns: { ID: 'externalId', F: 'firstName', L: 'lastName', Type: 'type', Year: 'title', Gr: 'grade' }, fixedType: null, fixedBuilding: null };
	const check = (rows: string[]) => fieldMismatches(readImport(['ID,F,L,Type,Year,Gr', ...rows].join('\n'), m).records, m);

	it('counts titles on students and grades on staff', () => {
		expect(check(['1,A,B,student,2029,9', '2,C,D,student,2030,', '3,E,F,staff,Science,10'])).toEqual([
			{ column: 'Year', field: 'title', type: 'student', count: 2, example: '2029' },
			{ column: 'Gr', field: 'grade', type: 'staff', count: 1, example: '10' }
		]);
	});
	it('ignores blanks and fields that fit', () => {
		expect(check(['1,A,B,student,,9', '2,C,D,staff,Science,'])).toEqual([]);
	});
});

const person = (over: Partial<ExistingPerson>): ExistingPerson => ({
	id: 'p' + over.externalId,
	externalId: '0',
	type: 'student',
	firstName: 'A',
	lastName: 'B',
	building: 'HS',
	grade: '9',
	title: null,
	customFields: {},
	active: true,
	...over
});

describe('planImport', () => {
	const { records } = readImport(csv(['101,A,B,student,HS,9,,', '102,Cam,Ray,student,HS,10,B4,', '103,New,Kid,student,HS,9,,']), mapping);

	it('sorts rows into add, update and unchanged', () => {
		const plan = planImport(records, [person({ externalId: '101' }), person({ externalId: '102', firstName: 'Cameron', lastName: 'Ray', grade: '9' })], { full: false });
		expect(plan.add.map((r) => r.externalId)).toEqual(['103']);
		expect(plan.update).toEqual([
			expect.objectContaining({ externalId: '102', fields: ['first name', 'grade', 'other fields'], set: { firstName: 'Cam', grade: '10', customFields: { Locker: 'B4' } } })
		]);
		expect(plan.unchanged).toBe(1);
		expect(plan.deactivate).toEqual([]);
	});

	it('matches IDs ignoring case and reactivates', () => {
		const { records } = readImport(csv(['s-1,A,B,student,HS,9,,']), mapping);
		const plan = planImport(records, [person({ externalId: 'S-1', active: false })], { full: false });
		expect(plan.update[0]).toMatchObject({ fields: ['active again'], set: { active: true } });
	});

	it('full import deactivates only people sharing a type and building with the file', () => {
		const existing = [
			person({ externalId: '101' }),
			person({ externalId: '900' }), // HS student, missing → deactivate
			person({ externalId: '901', building: 'MS' }), // other building → keep
			person({ externalId: '902', type: 'staff' }), // other type → keep
			person({ externalId: '903', active: false }) // already inactive → skip
		];
		const plan = planImport(records, existing, { full: true });
		expect(plan.deactivate.map((d) => d.externalId)).toEqual(['900']);
		expect(plan.deactivateScope).toEqual({ types: ['student'], buildings: ['HS'] });
	});

	it('partial import never deactivates', () => {
		expect(planImport(records, [person({ externalId: '900' })], { full: false }).deactivate).toEqual([]);
	});
});

import { expect, it } from 'vitest';
import { parseCsv } from './csv.ts';
import { mappingProblems, suggestMapping } from './mapping.ts';
import { importTemplateCsv, TEMPLATE_COLUMNS } from './template.ts';

it('every template column maps to the right place with nothing left to choose', () => {
	const custom = ['Homeroom', 'Bus, AM', 'Department', 'Año'];
	const rows = parseCsv(importTemplateCsv(custom));
	expect(rows).toHaveLength(1);
	const mapping = suggestMapping(rows[0], custom);
	expect(mapping.columns).toEqual({
		...Object.fromEntries(TEMPLATE_COLUMNS.map((c) => [c.header, c.target])),
		Homeroom: 'custom',
		'Bus, AM': 'custom',
		Department: 'custom',
		Año: 'custom'
	});
	expect(mappingProblems(mapping)).toEqual([]);
});

it('never repeats a header', () => {
	const [headers] = parseCsv(importTemplateCsv(['photo file name', 'Homeroom']));
	expect(headers).toEqual([...TEMPLATE_COLUMNS.map((c) => c.header), 'Homeroom']);
});

it("doesn't start with ID, which Excel mistakes for a SYLK file", () => {
	expect(TEMPLATE_COLUMNS[0].header).not.toMatch(/^ID/);
});

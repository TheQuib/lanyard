import { describe, expect, it } from 'vitest';
import { decodeCsvBytes, parseCsv } from './csv.ts';

describe('parseCsv', () => {
	it('handles quotes, embedded commas, quotes and newlines', () => {
		const text = 'ID,Name,Note\r\n1,"Lee, Pat","said ""hi""\nthen left"\r\n2,Sam,\r\n';
		expect(parseCsv(text)).toEqual([
			['ID', 'Name', 'Note'],
			['1', 'Lee, Pat', 'said "hi"\nthen left'],
			['2', 'Sam', '']
		]);
	});
	it('strips a BOM and skips blank lines', () => {
		expect(parseCsv('﻿A,B\n\n1,2')).toEqual([['A', 'B'], ['1', '2']]);
	});
	it('detects semicolons and tabs', () => {
		expect(parseCsv('A;B\n1;2')).toEqual([['A', 'B'], ['1', '2']]);
		expect(parseCsv('A\tB\n1\t2')).toEqual([['A', 'B'], ['1', '2']]);
	});
	it('handles old Mac line endings', () => {
		expect(parseCsv('A,B\r1,2\r')).toEqual([['A', 'B'], ['1', '2']]);
	});
});

describe('decodeCsvBytes', () => {
	it('reads UTF-8 and falls back to Windows-1252', () => {
		expect(decodeCsvBytes(new TextEncoder().encode('José'))).toBe('José');
		expect(decodeCsvBytes(new Uint8Array([0x4a, 0x6f, 0x73, 0xe9]))).toBe('José');
	});
});

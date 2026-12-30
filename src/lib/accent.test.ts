import { readFileSync } from 'node:fs';
import { brandFor } from 'pebble/theme';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/app.css', 'utf8');

describe('accent', () => {
	it.each(['light', 'dark'] as const)('matches what Pebble works out (%s)', (theme) => {
		const block = css.match(new RegExp(`\\.theme-${theme} \\{([^}]*)\\}`))![1];
		const value = (name: string) => block.match(new RegExp(`${name}: (#[0-9a-f]{6})`))![1];
		const want = brandFor(theme, '#d38229');
		expect({ brand: value('--brand'), ink: value('--on-brand'), brandLine: value('--brand-line'), brandInk: value('--brand-ink') }).toEqual(want);
	});
});

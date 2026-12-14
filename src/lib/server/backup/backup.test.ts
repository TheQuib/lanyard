import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listZip } from '#lib/photos/zip.ts';
import { openSqlite } from '../db/sqlite.ts';
import { people } from '../db/schema.ts';
import { createBackup } from './index.ts';
import { zipStream } from './zip-writer.ts';

let dir: string;
beforeEach(async () => {
	dir = await mkdtemp(path.join(tmpdir(), 'lanyard-backup-test-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const collect = async (s: ReadableStream<Uint8Array>) => new Blob([await new Response(s).arrayBuffer()]);

describe('zip writer', () => {
	it('writes zips our own reader (and so any unzip tool) can open', async () => {
		const file = path.join(dir, 'a.bin');
		await writeFile(file, new Uint8Array([1, 2, 3, 4]));
		const zip = await collect(zipStream([
			{ name: 'hello.txt', data: new TextEncoder().encode('hi') },
			{ name: 'photos/people/p1/x.jpg', data: { path: file, size: 4 } }
		]));
		const entries = await listZip(zip);
		expect(entries.map((e) => e.name)).toEqual(['hello.txt', 'photos/people/p1/x.jpg']);
		expect(await (await entries[0].read()).text()).toBe('hi');
		expect(new Uint8Array(await (await entries[1].read()).arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));
	});
});

describe('createBackup', () => {
	it('includes a working database snapshot and the photos', async () => {
		const { db } = openSqlite(path.join(dir, 'lanyard.db'), 'drizzle');
		await db.insert(people).values({ externalId: '1', type: 'student', firstName: 'Avery', lastName: 'K' });
		await mkdir(path.join(dir, 'photos/people/p1'), { recursive: true });
		await writeFile(path.join(dir, 'photos/people/p1/a.jpg'), 'jpeg');
		await writeFile(path.join(dir, 'photos/people/p1/b.jpg.123.tmp'), 'partial');

		const { stream, photos, bytes } = await createBackup(db, dir);
		const zip = await collect(stream);
		expect(photos).toBe(1);
		expect(zip.size).toBe(bytes);
		const entries = await listZip(zip);
		expect(entries.map((e) => e.name)).toEqual(['README.txt', 'lanyard.db', 'photos/people/p1/a.jpg']);

		// A standard unzip tool agrees the archive and its checksums are good.
		const zipPath = path.join(dir, 'backup.zip');
		await writeFile(zipPath, new Uint8Array(await zip.arrayBuffer()));
		try {
			expect(execFileSync('unzip', ['-t', zipPath]).toString()).toContain('No errors detected');
		} catch (err) {
			if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
		}

		const restored = path.join(dir, 'restored.db');
		await writeFile(restored, new Uint8Array(await (await entries[1].read()).arrayBuffer()));
		const check = new Database(restored, { readonly: true });
		expect(check.prepare('select first_name from people').get()).toEqual({ first_name: 'Avery' });
		check.close();
	});
});

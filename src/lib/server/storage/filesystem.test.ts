import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createFilesystemStorage } from './filesystem.ts';
import type { PhotoStorage } from './index.ts';

let dir: string;
let store: PhotoStorage;

beforeEach(async () => {
	dir = await mkdtemp(path.join(tmpdir(), 'lanyard-'));
	store = createFilesystemStorage(dir);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('filesystem storage', () => {
	it('round-trips a file', async () => {
		await store.put('people/abc/1.jpg', new Uint8Array([1, 2, 3]), 'image/jpeg');
		const obj = await store.get('people/abc/1.jpg');
		expect(obj?.contentType).toBe('image/jpeg');
		expect(obj?.size).toBe(3);
		expect(new Uint8Array(await new Response(obj!.body).arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
	});
	it('returns null for missing files', async () => {
		expect(await store.get('nope.jpg')).toBeNull();
	});
	it('deletes', async () => {
		await store.put('a.jpg', new Uint8Array([1]), 'image/jpeg');
		await store.delete('a.jpg');
		expect(await store.get('a.jpg')).toBeNull();
	});
	it('rejects keys that escape the folder', async () => {
		for (const key of ['../x.jpg', '/etc/passwd', 'a/../../x', 'a//b', '.hidden']) {
			await expect(store.put(key, new Uint8Array(), 'image/jpeg')).rejects.toThrow(/Invalid storage key/);
		}
	});
});

// Local adapter: files in a folder on the data volume. Node-only code belongs here.
import { createReadStream } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { assertValidKey, type PhotoStorage } from './index.ts';

const TYPES: Record<string, string> = {
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.png': 'image/png',
	'.webp': 'image/webp'
};

export function createFilesystemStorage(root: string): PhotoStorage {
	const resolve = (key: string) => {
		assertValidKey(key);
		const full = path.resolve(root, key);
		if (!full.startsWith(path.resolve(root) + path.sep)) throw new Error(`Invalid storage key: ${key}`);
		return full;
	};

	return {
		async put(key, data) {
			const full = resolve(key);
			await mkdir(path.dirname(full), { recursive: true });
			// Write then rename so a crash never leaves a half-written photo.
			const tmp = `${full}.${crypto.randomUUID()}.tmp`;
			await writeFile(tmp, data);
			await rename(tmp, full);
		},
		async get(key) {
			const full = resolve(key);
			try {
				const info = await stat(full);
				const body = Readable.toWeb(createReadStream(full)) as ReadableStream<Uint8Array>;
				const contentType = TYPES[path.extname(full).toLowerCase()] ?? 'application/octet-stream';
				return { body, contentType, size: info.size };
			} catch (err) {
				if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
				throw err;
			}
		},
		async delete(key) {
			await rm(resolve(key), { force: true });
		}
	};
}

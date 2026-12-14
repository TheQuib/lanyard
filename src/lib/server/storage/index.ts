/** Where photo files live. Filesystem today, R2 later. Keys use forward slashes. */
export interface StoredObject {
	body: ReadableStream<Uint8Array>;
	contentType: string;
	size: number;
}

export interface PhotoStorage {
	put(key: string, data: Uint8Array, contentType: string): Promise<void>;
	get(key: string): Promise<StoredObject | null>;
	delete(key: string): Promise<void>;
}

const KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/;

/** Rejects keys that could escape the store (.., absolute paths, odd characters). */
export function assertValidKey(key: string): void {
	if (!KEY_PATTERN.test(key) || key.split('/').some((part) => part === '..' || part === '.')) {
		throw new Error(`Invalid storage key: ${key}`);
	}
}

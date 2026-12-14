/**
 * Minimal ZIP reader for picture-day exports. Reads the central directory with
 * Blob.slice and inflates one entry at a time with DecompressionStream, so a
 * large zip never has to fit in memory. Supports stored and deflate entries.
 */
export interface ZipEntry {
	name: string;
	size: number;
	read(): Promise<Blob>;
}

const u16 = (v: DataView, o: number) => v.getUint16(o, true);
const u32 = (v: DataView, o: number) => v.getUint32(o, true);

async function view(blob: Blob, start: number, end: number): Promise<DataView> {
	return new DataView(await blob.slice(start, end).arrayBuffer());
}

export class ZipError extends Error {}

export async function listZip(file: Blob): Promise<ZipEntry[]> {
	// End of central directory: last 22 bytes + up to 64 KB comment.
	const tailStart = Math.max(0, file.size - 22 - 0xffff);
	const tail = await view(file, tailStart, file.size);
	let eocd = -1;
	for (let i = tail.byteLength - 22; i >= 0; i--) {
		if (u32(tail, i) === 0x06054b50) {
			eocd = i;
			break;
		}
	}
	if (eocd < 0) throw new ZipError('Not a zip file');
	const count = u16(tail, eocd + 10);
	const cdSize = u32(tail, eocd + 12);
	const cdOffset = u32(tail, eocd + 16);
	if (cdOffset === 0xffffffff || count === 0xffff) throw new ZipError('Zip is too large. Split it into smaller zips.');

	const cd = await view(file, cdOffset, cdOffset + cdSize);
	const decoder = new TextDecoder();
	const entries: ZipEntry[] = [];
	let p = 0;
	for (let n = 0; n < count; n++) {
		if (u32(cd, p) !== 0x02014b50) throw new ZipError('Zip file is damaged');
		const flags = u16(cd, p + 8);
		const method = u16(cd, p + 10);
		const compressed = u32(cd, p + 20);
		const size = u32(cd, p + 24);
		const nameLen = u16(cd, p + 28);
		const extraLen = u16(cd, p + 30);
		const commentLen = u16(cd, p + 32);
		const localOffset = u32(cd, p + 42);
		const name = decoder.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
		p += 46 + nameLen + extraLen + commentLen;
		if (name.endsWith('/')) continue;

		entries.push({
			name,
			size,
			async read() {
				if (flags & 1) throw new ZipError(`${name} is password protected`);
				const local = await view(file, localOffset, localOffset + 30);
				if (u32(local, 0) !== 0x04034b50) throw new ZipError('Zip file is damaged');
				const start = localOffset + 30 + u16(local, 26) + u16(local, 28);
				const data = file.slice(start, start + compressed);
				if (method === 0) return data;
				if (method !== 8) throw new ZipError(`${name} uses an unsupported compression`);
				const stream = data.stream().pipeThrough(new DecompressionStream('deflate-raw'));
				return new Response(stream).blob();
			}
		});
	}
	return entries;
}

/** "photos/240318.JPG" → "240318". */
export function idFromFileName(name: string): string {
	const base = name.split(/[\\/]/).pop() ?? '';
	return base.replace(/\.[^.]+$/, '').trim();
}

export const isImageName = (name: string) =>
	/\.(jpe?g|png|heic|webp)$/i.test(name) && !/(^|\/)(__MACOSX|\.)/.test(name);

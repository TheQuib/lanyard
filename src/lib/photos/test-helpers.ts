import { deflateRawSync } from 'node:zlib';

/** Smallest byte sequence jpegSize accepts: SOI, an APP0 segment, then SOF0 with the size. */
export function fakeJpeg(width: number, height: number, extra = 0): Uint8Array<ArrayBuffer> {
	return new Uint8Array([
		0xff, 0xd8,
		0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
		0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x03, ...new Array(12).fill(0),
		...new Array(extra).fill(0),
		0xff, 0xd9
	]);
}

/** Builds a zip in memory. `deflate` picks the compression per file. */
export function makeZip(files: { name: string; data: Uint8Array; deflate?: boolean }[]): Uint8Array<ArrayBuffer> {
	const enc = new TextEncoder();
	const locals: number[] = [];
	const central: number[] = [];
	const u16 = (n: number) => [n & 255, (n >> 8) & 255];
	const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
	for (const f of files) {
		const name = enc.encode(f.name);
		const body = f.deflate ? new Uint8Array(deflateRawSync(f.data)) : f.data;
		const method = f.deflate ? 8 : 0;
		const offset = locals.length;
		locals.push(...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(method), ...u16(0), ...u16(0), ...u32(0), ...u32(body.length), ...u32(f.data.length), ...u16(name.length), ...u16(0), ...name, ...body);
		central.push(...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(method), ...u16(0), ...u16(0), ...u32(0), ...u32(body.length), ...u32(f.data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name);
	}
	const end = [...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(central.length), ...u32(locals.length), ...u16(0)];
	return new Uint8Array([...locals, ...central, ...end]);
}

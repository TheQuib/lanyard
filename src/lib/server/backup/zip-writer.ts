import { createReadStream } from 'node:fs';
import { crc32 } from 'node:zlib';

/** Zip files can't go past 4 GB without ZIP64; backups refuse rather than write a broken file. */
export const MAX_ZIP_BYTES = 0xffff_fff0;

export interface ZipSource {
	name: string;
	/** Bytes, or a path read twice from disk (once for the checksum, once to send). */
	data: Uint8Array | { path: string; size: number };
	modified?: Date;
}

function dosTime(d: Date) {
	const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
	const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
	return { time, date };
}

async function* chunks(src: ZipSource['data']): AsyncGenerator<Uint8Array> {
	if (src instanceof Uint8Array) yield src;
	else for await (const c of createReadStream(src.path)) yield c as Uint8Array;
}

async function checksum(src: ZipSource['data']): Promise<number> {
	let crc = 0;
	for await (const c of chunks(src)) crc = crc32(c, crc);
	return crc >>> 0;
}

const size = (src: ZipSource['data']) => (src instanceof Uint8Array ? src.length : src.size);

/** Total bytes a zip of `sources` will take. */
export function zipSize(sources: ZipSource[]): number {
	const enc = new TextEncoder();
	return sources.reduce((t, s) => t + size(s.data) + 30 + 46 + 2 * enc.encode(s.name).length, 22);
}

/** Streams an uncompressed zip (photos are already JPEG, so compression gains little). */
export function zipStream(sources: ZipSource[]): ReadableStream<Uint8Array> {
	const enc = new TextEncoder();
	const central: Uint8Array[] = [];
	let offset = 0;

	async function* generate(): AsyncGenerator<Uint8Array> {
		for (const s of sources) {
			const name = enc.encode(s.name);
			const n = size(s.data);
			const crc = await checksum(s.data);
			const { time, date } = dosTime(s.modified ?? new Date());
			const local = new DataView(new ArrayBuffer(30));
			local.setUint32(0, 0x04034b50, true);
			local.setUint16(4, 20, true);
			local.setUint16(6, 0x0800, true); // UTF-8 names
			local.setUint16(8, 0, true); // stored
			local.setUint16(10, time, true);
			local.setUint16(12, date, true);
			local.setUint32(14, crc, true);
			local.setUint32(18, n, true);
			local.setUint32(22, n, true);
			local.setUint16(26, name.length, true);
			const head = new Uint8Array(local.buffer);
			yield head;
			yield name;
			let sent = 0;
			for await (const c of chunks(s.data)) {
				sent += c.length;
				yield c;
			}
			if (sent !== n) throw new Error(`${s.name} changed while the backup was being made.`);

			const cd = new DataView(new ArrayBuffer(46));
			cd.setUint32(0, 0x02014b50, true);
			cd.setUint16(4, 20, true);
			cd.setUint16(6, 20, true);
			cd.setUint16(8, 0x0800, true);
			cd.setUint16(10, 0, true);
			cd.setUint16(12, time, true);
			cd.setUint16(14, date, true);
			cd.setUint32(16, crc, true);
			cd.setUint32(20, n, true);
			cd.setUint32(24, n, true);
			cd.setUint16(28, name.length, true);
			cd.setUint32(42, offset, true);
			central.push(new Uint8Array(cd.buffer), name);
			offset += 30 + name.length + n;
		}
		const cdSize = central.reduce((t, c) => t + c.length, 0);
		for (const c of central) yield c;
		const end = new DataView(new ArrayBuffer(22));
		end.setUint32(0, 0x06054b50, true);
		end.setUint16(8, sources.length, true);
		end.setUint16(10, sources.length, true);
		end.setUint32(12, cdSize, true);
		end.setUint32(16, offset, true);
		yield new Uint8Array(end.buffer);
	}

	const it = generate();
	return new ReadableStream({
		async pull(controller) {
			try {
				const { value, done } = await it.next();
				if (done) controller.close();
				else controller.enqueue(value);
			} catch (err) {
				controller.error(err);
			}
		},
		async cancel() {
			await it.return(undefined);
		}
	});
}

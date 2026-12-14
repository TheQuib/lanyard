import { describe, expect, it } from 'vitest';
import { clampCrop, cropRect, initialCrop, outputSize, panCrop } from './crop.ts';
import { jpegSize } from './jpeg.ts';
import { idFromFileName, isImageName, listZip } from './zip.ts';
import { fakeJpeg, makeZip } from './test-helpers.ts';

describe('crop', () => {
	it('starts with the largest centred 4:5 crop', () => {
		expect(cropRect(initialCrop(1920, 1080), 1920, 1080)).toEqual({ x: 528, y: 0, width: 864, height: 1080 });
		expect(cropRect(initialCrop(1000, 2000), 1000, 2000)).toEqual({ x: 0, y: 375, width: 1000, height: 1250 });
	});
	it('zooms around the centre and stays inside the image', () => {
		const r = cropRect({ zoom: 2, cx: 960, cy: 540 }, 1920, 1080);
		expect(r).toEqual({ x: 744, y: 270, width: 432, height: 540 });
		expect(clampCrop({ zoom: 2, cx: 0, cy: 0 }, 1920, 1080)).toEqual({ zoom: 2, cx: 216, cy: 270 });
		expect(clampCrop({ zoom: 99, cx: 960, cy: 540 }, 1920, 1080).zoom).toBe(4);
		expect(clampCrop({ zoom: 0.2, cx: 960, cy: 540 }, 1920, 1080).zoom).toBe(1);
	});
	it('pans opposite to the drag, scaled to image pixels', () => {
		const s = panCrop({ zoom: 1, cx: 960, cy: 540 }, 100, 0, 432, 1920, 1080);
		expect(s.cx).toBe(760); // crop is 864 px wide shown at 432 px → 2 image px per screen px
	});
	it('never upscales', () => {
		expect(outputSize({ x: 0, y: 0, width: 2000, height: 2500 })).toEqual({ width: 960, height: 1200 });
		expect(outputSize({ x: 0, y: 0, width: 400, height: 500 })).toEqual({ width: 400, height: 500 });
	});
});

describe('jpegSize', () => {
	it('reads the frame size', () => expect(jpegSize(fakeJpeg(960, 1200))).toEqual({ width: 960, height: 1200 }));
	it('rejects non-JPEGs', () => {
		expect(jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
		expect(jpegSize(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull();
	});
});

describe('zip', () => {
	it('lists entries and reads stored and deflated files', async () => {
		const a = new TextEncoder().encode('first photo bytes '.repeat(50));
		const b = new TextEncoder().encode('second');
		const zip = new Blob([makeZip([
			{ name: 'Picture Day/240318.JPG', data: a, deflate: true },
			{ name: 'Picture Day/', data: new Uint8Array() },
			{ name: '240412.jpg', data: b }
		])]);
		const entries = await listZip(zip);
		expect(entries.map((e) => e.name)).toEqual(['Picture Day/240318.JPG', '240412.jpg']);
		expect(new Uint8Array(await (await entries[0].read()).arrayBuffer())).toEqual(a);
		expect(await (await entries[1].read()).text()).toBe('second');
	});
	it('rejects things that are not zips', async () => {
		await expect(listZip(new Blob(['hello']))).rejects.toThrow('Not a zip file');
	});
	it('gets IDs from file names and skips junk', () => {
		expect(idFromFileName('Picture Day/240318.JPG')).toBe('240318');
		expect(idFromFileName('S-1042.jpeg')).toBe('S-1042');
		expect(isImageName('a/240318.jpg')).toBe(true);
		expect(isImageName('__MACOSX/._240318.jpg')).toBe(false);
		expect(isImageName('.DS_Store')).toBe(false);
		expect(isImageName('roster.csv')).toBe(false);
	});
});

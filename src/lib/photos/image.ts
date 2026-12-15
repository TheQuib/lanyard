/** Browser-only helpers: decode, crop, resize and upload photos. */
import { outputSize, PHOTO_SIZE, THUMB_SIZE, type Rect } from './crop.ts';

export type Source = ImageBitmap | HTMLVideoElement | HTMLCanvasElement;

export function sourceSize(s: Source): { width: number; height: number } {
	if (s instanceof HTMLVideoElement) return { width: s.videoWidth, height: s.videoHeight };
	return { width: s.width, height: s.height };
}

/** The file itself couldn't be read (moved, not downloaded from a cloud drive, no permission). */
export class PhotoReadError extends Error {}

/**
 * Decodes an image file, applying its EXIF rotation.
 * Reads the whole file first, so a file that can't be read isn't mistaken for a bad image.
 * Falls back to an <img>, which opens some photos (and works in some browsers) where createImageBitmap doesn't.
 */
export async function decodeImage(file: Blob): Promise<ImageBitmap | HTMLCanvasElement> {
	let blob: Blob;
	try {
		blob = new Blob([await file.arrayBuffer()], { type: file.type });
	} catch (err) {
		throw new PhotoReadError("Couldn't read the file", { cause: err });
	}
	try {
		return await createImageBitmap(blob, { imageOrientation: 'from-image' });
	} catch (err) {
		console.warn('createImageBitmap failed; trying <img>', err);
		return decodeWithImg(blob);
	}
}

async function decodeWithImg(blob: Blob): Promise<HTMLCanvasElement> {
	const url = URL.createObjectURL(blob);
	try {
		const img = new Image();
		img.src = url;
		await img.decode();
		const canvas = document.createElement('canvas');
		canvas.width = img.naturalWidth;
		canvas.height = img.naturalHeight;
		canvas.getContext('2d')!.drawImage(img, 0, 0);
		return canvas;
	} finally {
		URL.revokeObjectURL(url);
	}
}

/** Copies the current video frame so it can be cropped after the camera moves on. */
export function grabFrame(video: HTMLVideoElement): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = video.videoWidth;
	canvas.height = video.videoHeight;
	canvas.getContext('2d')!.drawImage(video, 0, 0);
	return canvas;
}

/** Draws `rect` of `source` at `size`, halving in steps so large shrinks stay sharp. */
function render(source: Source, rect: Rect, size: { width: number; height: number }): HTMLCanvasElement {
	let src: CanvasImageSource = source;
	let r = rect;
	while (r.width > size.width * 2) {
		const step = document.createElement('canvas');
		step.width = Math.round(r.width / 2);
		step.height = Math.round(r.height / 2);
		const ctx = step.getContext('2d')!;
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(src, r.x, r.y, r.width, r.height, 0, 0, step.width, step.height);
		src = step;
		r = { x: 0, y: 0, width: step.width, height: step.height };
	}
	const out = document.createElement('canvas');
	out.width = size.width;
	out.height = size.height;
	const ctx = out.getContext('2d')!;
	ctx.imageSmoothingQuality = 'high';
	ctx.fillStyle = '#fff';
	ctx.fillRect(0, 0, size.width, size.height);
	ctx.drawImage(src, r.x, r.y, r.width, r.height, 0, 0, size.width, size.height);
	return out;
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
	return new Promise((resolve, reject) =>
		canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode photo'))), 'image/jpeg', quality)
	);
}

/** Full photo (up to 960 × 1200) and a thumbnail, both JPEG. */
export async function makePhotoFiles(source: Source, rect: Rect): Promise<{ photo: Blob; thumb: Blob }> {
	const full = render(source, rect, outputSize(rect, PHOTO_SIZE));
	const thumb = render(full, { x: 0, y: 0, width: full.width, height: full.height }, THUMB_SIZE);
	return { photo: await toJpeg(full, 0.86), thumb: await toJpeg(thumb, 0.8) };
}

export type UploadResult = { ok: true; photoId?: string; personId: string; skipped?: boolean } | { ok: false; error: string };

export async function uploadPhoto(
	files: { photo: Blob; thumb: Blob },
	who: { personId: string } | { externalId: string },
	source: 'capture' | 'upload' | 'bulk',
	options: { skipExisting?: boolean; signal?: AbortSignal } = {}
): Promise<UploadResult> {
	const form = new FormData();
	form.set('photo', files.photo, 'photo.jpg');
	form.set('thumb', files.thumb, 'thumb.jpg');
	form.set('source', source);
	if ('personId' in who) form.set('personId', who.personId);
	else form.set('externalId', who.externalId);
	if (options.skipExisting) form.set('skipExisting', '1');
	try {
		const res = await fetch('/photos/upload', { method: 'POST', body: form, signal: options.signal });
		const body = (await res.json().catch(() => null)) as UploadResult | null;
		if (body) return body;
		return { ok: false, error: res.status === 401 ? "You're signed out. Sign in again." : "Photo didn't save. Try again." };
	} catch {
		return { ok: false, error: "Photo didn't save. Check the connection and try again." };
	}
}

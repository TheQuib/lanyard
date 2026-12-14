/** Badge photo shape: 104 × 130 on the badge, i.e. 4:5 portrait. */
export const PHOTO_ASPECT = 4 / 5;
export const PHOTO_SIZE = { width: 960, height: 1200 };
export const THUMB_SIZE = { width: 192, height: 240 };

export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

/**
 * Crop state: `zoom` 1 means the crop is as large as the image allows.
 * `cx`, `cy` are the crop centre in image pixels.
 */
export interface CropState {
	zoom: number;
	cx: number;
	cy: number;
}

export const MAX_ZOOM = 4;

/** Largest 4:5 crop that fits the image. */
function baseSize(imgW: number, imgH: number) {
	const width = Math.min(imgW, imgH * PHOTO_ASPECT);
	return { width, height: width / PHOTO_ASPECT };
}

export function initialCrop(imgW: number, imgH: number): CropState {
	return { zoom: 1, cx: imgW / 2, cy: imgH / 2 };
}

/** Keeps the crop inside the image and zoom within limits. */
export function clampCrop(s: CropState, imgW: number, imgH: number): CropState {
	const zoom = Math.min(MAX_ZOOM, Math.max(1, s.zoom));
	const { width, height } = cropRect({ ...s, zoom }, imgW, imgH, false);
	const cx = Math.min(imgW - width / 2, Math.max(width / 2, s.cx));
	const cy = Math.min(imgH - height / 2, Math.max(height / 2, s.cy));
	return { zoom, cx, cy };
}

/** Crop rectangle in image pixels. */
export function cropRect(s: CropState, imgW: number, imgH: number, clamp = true): Rect {
	const state = clamp ? clampCrop(s, imgW, imgH) : s;
	const base = baseSize(imgW, imgH);
	const width = base.width / state.zoom;
	const height = base.height / state.zoom;
	return { x: state.cx - width / 2, y: state.cy - height / 2, width, height };
}

/** Moves the crop by a drag of (dx, dy) screen pixels, where the crop frame is `frameW` pixels wide on screen. */
export function panCrop(s: CropState, dx: number, dy: number, frameW: number, imgW: number, imgH: number): CropState {
	const { width } = cropRect(s, imgW, imgH);
	const k = width / frameW;
	return clampCrop({ ...s, cx: s.cx - dx * k, cy: s.cy - dy * k }, imgW, imgH);
}

/** Output size: 960 × 1200, or smaller if the crop is smaller (never upscale). */
export function outputSize(crop: Rect, max = PHOTO_SIZE): { width: number; height: number } {
	const height = Math.round(Math.min(max.height, crop.height));
	return { width: Math.round(height * PHOTO_ASPECT), height };
}

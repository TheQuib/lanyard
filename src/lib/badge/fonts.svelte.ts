import { resetMeasureCache } from './measure.ts';

/** Becomes true once web fonts are ready, so text is measured with the real font. */
export const fonts = $state({ ready: false });

if (typeof document !== 'undefined') {
	document.fonts.ready.then(() => {
		resetMeasureCache();
		fonts.ready = true;
	});
}

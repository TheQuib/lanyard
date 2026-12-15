/** Light, dark, or follow the computer's setting. Stored in a cookie so the server can set it before the page paints. */
export const THEME_COOKIE = 'lanyard_theme';
export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export const readTheme = (v: string | undefined | null): Theme => (v === 'light' || v === 'dark' ? v : 'system');

/** Applies a choice at once and remembers it for a year. */
export function setTheme(t: Theme) {
	if (t === 'system') delete document.documentElement.dataset.theme;
	else document.documentElement.dataset.theme = t;
	document.cookie = `${THEME_COOKIE}=${t}; path=/; max-age=31536000; samesite=lax`;
}

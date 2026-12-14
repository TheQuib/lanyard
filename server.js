// Production entry. Sets the origin for SvelteKit's CSRF checks from PUBLIC_URL,
// then starts the built app. Database migrations run inside the app on startup.
if (!process.env.ORIGIN && process.env.PUBLIC_URL) {
	process.env.ORIGIN = new URL(process.env.PUBLIC_URL).origin;
}
await import('./build/index.js');

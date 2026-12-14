import { defineConfig } from '@playwright/test';

// Runs against the dev server, which offers a development sign-in when Entra isn't configured.
// Vite allows one dev server per project, so this reuses one already running on 5173.
export default defineConfig({
	testDir: 'tests/e2e',
	use: { baseURL: 'http://localhost:5173' },
	webServer: {
		command: 'npm run dev -- --port 5173 --strictPort',
		port: 5173,
		reuseExistingServer: true
	},
	projects: [
		{ name: 'chromium', use: { browserName: 'chromium' } },
		{ name: 'webkit', use: { browserName: 'webkit' } }
	]
});

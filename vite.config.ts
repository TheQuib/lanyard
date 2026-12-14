import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// The version shown in the app. Release images get APP_VERSION from their git tag
// (see .github/workflows/release.yml); anything else is a dev build of package.json's version.
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const version = process.env.APP_VERSION || `${pkg.version}-dev`;
let commit = process.env.APP_COMMIT ?? '';
if (!commit) {
	try {
		commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
	} catch {
		// Not a git checkout (a Docker build without APP_COMMIT): leave it blank.
	}
}

export default defineConfig({
	define: {
		__APP_VERSION__: JSON.stringify(version),
		__APP_COMMIT__: JSON.stringify(commit.slice(0, 7))
	},
	plugins: [
		sveltekit({
			adapter: adapter({ out: 'build' })
		})
	],
	test: {
		include: ['src/**/*.test.ts'],
		environment: 'node'
	}
});

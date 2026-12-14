import { json } from '@sveltejs/kit';
import { COMMIT, VERSION } from '#lib/version.ts';

/** For the container health check and for seeing what's running: curl http://host:3000/healthz */
export const GET = () => json({ status: 'ok', version: VERSION, commit: COMMIT || null }, { headers: { 'cache-control': 'no-store' } });

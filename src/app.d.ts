import type { Session, User } from '#lib/server/db/schema.ts';

declare global {
	/** Set at build time in vite.config.ts. */
	const __APP_VERSION__: string;
	const __APP_COMMIT__: string;

	namespace App {
		interface Locals {
			user: User | null;
			session: Session | null;
		}
		interface Error {
			message: string;
		}
	}
}

export {};

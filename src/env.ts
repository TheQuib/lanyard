import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => (value ? value : undefined);

/**
 * Runtime settings. Read from the environment when the server starts.
 * Setup details for each one are in docs/ADMIN.md.
 */
export const variables = defineEnvVars({
	DATA_DIR: {
		description: 'Folder for the database file and photos. Mount a volume here.',
		schema: (value) => value || './data'
	},
	PUBLIC_URL: {
		description: 'Address people use to reach the app, e.g. https://badges.district.org',
		schema: (value) => {
			if (!value) return undefined;
			const url = new URL(value);
			return url.origin;
		}
	},
	ENTRA_TENANT_ID: { description: 'Microsoft Entra tenant (directory) ID', schema: optional },
	ENTRA_CLIENT_ID: { description: 'App registration client ID', schema: optional },
	ENTRA_CLIENT_SECRET: { description: 'App registration client secret', schema: optional },
	ROLE_ADMIN_GROUP: { description: 'Entra group object ID for admins', schema: optional },
	ROLE_OPERATOR_GROUP: { description: 'Entra group object ID for operators', schema: optional },
	ROLE_VIEWER_GROUP: { description: 'Entra group object ID for viewers', schema: optional },
	SESSION_SECRET: {
		description: 'Long random string used to protect sign-in sessions (32+ characters)',
		schema: (value) => {
			if (value && value.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
			return optional(value);
		}
	}
});

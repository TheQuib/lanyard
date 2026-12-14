export const ROLES = ['admin', 'operator', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
	admin: 'Admin',
	operator: 'Operator',
	viewer: 'Viewer'
};

const RANK: Record<Role, number> = { viewer: 1, operator: 2, admin: 3 };

/** True when `role` is at least `required`. */
export function hasRole(role: Role | null | undefined, required: Role): boolean {
	return !!role && RANK[role] >= RANK[required];
}

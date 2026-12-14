import type { Role } from '#lib/roles.ts';

export type RoleGroups = Partial<Record<Role, string>>;

/**
 * Picks the highest role whose Entra group the user belongs to.
 * Returns null when the user is in none of the configured groups.
 */
export function resolveRole(groupIds: readonly string[], groups: RoleGroups): Role | null {
	const member = new Set(groupIds.map((g) => g.toLowerCase()));
	for (const role of ['admin', 'operator', 'viewer'] as const) {
		const group = groups[role]?.toLowerCase();
		if (group && member.has(group)) return role;
	}
	return null;
}

import { error } from '@sveltejs/kit';
import { hasRole, type Role } from '#lib/roles.ts';
import type { User } from './db/schema.ts';

/** Throws 403 unless the signed-in user has at least `role`. */
export function requireRole(locals: App.Locals, role: Role): User {
	const user = locals.user;
	if (!user) error(401, "You're signed out. Sign in again.");
	if (!hasRole(user.role, role)) error(403, "You don't have access to this page.");
	return user;
}

/** Operators are limited to their assigned buildings. Admins and viewers see all. */
export function canEditBuilding(user: User, building: string | null): boolean {
	if (user.role === 'admin') return true;
	if (user.role !== 'operator') return false;
	return !!building && user.buildings.includes(building);
}

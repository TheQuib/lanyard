/** Plain-language names for audit log actions, grouped for filtering. */
export const AUDIT_GROUPS = {
	people: { label: 'People and imports', actions: ['person_create', 'person_update', 'roster_import', 'people_bulk_active'] },
	photos: { label: 'Photos', actions: ['photo_save', 'photo_set_current', 'photo_import'] },
	imports: { label: 'Imports', actions: ['roster_import', 'photo_import'] },
	print: { label: 'Printing', actions: ['print'] },
	templates: { label: 'Templates', actions: ['template_create', 'template_save', 'template_default', 'template_delete'] },
	access: { label: 'Sign-in and users', actions: ['sign_in', 'sign_in_denied', 'sign_out', 'user_buildings'] },
	fields: { label: 'Custom fields', actions: ['field_add', 'field_rename', 'field_delete', 'people_bulk_edit'] },
	buildings: { label: 'Buildings', actions: ['building_add', 'building_update', 'building_delete'] },
	organization: { label: 'Organization', actions: ['organization_update'] },
	backup: { label: 'Backups', actions: ['backup_download'] }
} as const;
export type AuditGroup = keyof typeof AUDIT_GROUPS;

type Details = Record<string, unknown> | null;
const num = (v: unknown) => (typeof v === 'number' ? v.toLocaleString() : '?');
const plural = (v: unknown, one: string, many: string) => `${num(v)} ${v === 1 ? one : many}`;

/** One line describing what happened. `target` is a display name when known. */
export function describeAudit(action: string, details: Details, target: string | null): string {
	const d = details ?? {};
	const who = target ?? 'someone';
	switch (action) {
		case 'person_create':
			return `Added ${who}`;
		case 'person_update':
			return Array.isArray(d.fields) && d.fields.length ? `Edited ${who}: ${d.fields.join(', ')}` : `Edited ${who}`;
		case 'roster_import':
			return `Imported people${d.file ? ` from ${String(d.file)}` : ''}: ${plural(d.added, 'added', 'added')}, ${plural(d.updated, 'updated', 'updated')}, ${plural(d.deactivated, 'marked inactive', 'marked inactive')}${d.full ? ' (full list)' : ''}`;
		case 'photo_import':
			return `Imported photos: ${plural(d.saved, 'saved', 'saved')}${d.skipped ? `, ${plural(d.skipped, 'skipped (already had one)', 'skipped (already had one)')}` : ''}${d.failed ? `, ${plural(d.failed, 'failed', 'failed')}` : ''}${d.unmatched ? `, ${plural(d.unmatched, 'not matched', 'not matched')}` : ''}`;
		case 'photo_save':
			return `Saved a photo for ${who}${d.source === 'bulk' ? ' (bulk upload)' : ''}`;
		case 'photo_set_current':
			return `Switched ${who} to an earlier photo`;
		case 'print':
			return `Printed ${plural(d.count, 'badge', 'badges')}${d.reason ? ` (${plural(d.reprints, 'reprint', 'reprints')}: ${d.reason})` : ''}`;
		case 'template_create':
			return `Created template ${String(d.name ?? who)}`;
		case 'template_save':
			return `Saved template ${String(d.name ?? who)}`;
		case 'template_default':
			return `Made ${String(d.name ?? who)} the ${d.personType === 'staff' ? 'staff' : 'student'} default`;
		case 'template_delete':
			return `Deleted template ${String(d.name ?? who)}`;
		case 'sign_in':
			return 'Signed in';
		case 'sign_in_denied':
			return `Sign-in refused for ${String(d.name ?? d.email ?? 'an unknown account')}: not in a Lanyard group`;
		case 'sign_out':
			return 'Signed out';
		case 'user_buildings':
			return `Changed buildings for ${who}${Array.isArray(d.buildings) ? `: ${d.buildings.join(', ') || 'none'}` : ''}`;
		case 'building_add':
			return `Added the building ${String(d.name)}`;
		case 'building_update':
			return d.from ? `Renamed the building ${String(d.from)} to ${String(d.to)}` : `Changed the building ${String(d.name)}`;
		case 'building_delete':
			return `Deleted the building ${String(d.name)}`;
		case 'organization_update':
			return d.from !== d.name ? `Renamed the organization from ${String(d.from)} to ${String(d.name)}` : `Changed the organization's short name to ${d.shortName ? String(d.shortName) : 'the full name'}`;
		case 'field_add':
			return `Added the field ${String(d.name)}`;
		case 'field_rename':
			return `Renamed the field ${String(d.from)} to ${String(d.to)}`;
		case 'field_delete':
			return `Deleted the field ${String(d.name)}`;
		case 'people_bulk_edit':
			return `Changed ${Array.isArray(d.fields) ? d.fields.join(', ') : 'fields'} for ${plural(d.count, 'person', 'people')}`;
		case 'people_bulk_active':
			return `Marked ${plural(d.count, 'person', 'people')} ${d.active ? 'active' : 'inactive'}`;
		case 'backup_download':
			return `Downloaded a backup (${plural(d.photos, 'photo', 'photos')})`;
		default:
			return action.replace(/_/g, ' ');
	}
}

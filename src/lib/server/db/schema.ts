import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { BadgeSide } from '#lib/badge/types.ts';
import type { PreviewPerson } from '#lib/badge/data.ts';

const id = () =>
	text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID());

const now = (name: string) =>
	integer(name, { mode: 'timestamp_ms' })
		.notNull()
		.default(sql`(unixepoch('subsec') * 1000)`);

export const people = sqliteTable(
	'people',
	{
		id: id(),
		externalId: text('external_id').notNull(),
		type: text('type', { enum: ['student', 'staff'] }).notNull(),
		firstName: text('first_name').notNull(),
		lastName: text('last_name').notNull(),
		building: text('building'),
		grade: text('grade'),
		title: text('title'),
		customFields: text('custom_fields', { mode: 'json' })
			.$type<Record<string, string>>()
			.notNull()
			.default({}),
		photoId: text('photo_id'),
		active: integer('active', { mode: 'boolean' }).notNull().default(true),
		updatedAt: now('updated_at')
	},
	(t) => [
		// IDs match ignoring case everywhere in the app, so the database enforces the same.
		uniqueIndex('people_external_id').on(sql`lower(${t.externalId})`),
		index('people_building').on(t.building),
		index('people_last_name').on(t.lastName)
	]
);

export const photos = sqliteTable(
	'photos',
	{
		id: id(),
		personId: text('person_id')
			.notNull()
			.references(() => people.id),
		/** Storage key, relative to the photo store. */
		filePath: text('file_path').notNull(),
		width: integer('width').notNull(),
		height: integer('height').notNull(),
		createdBy: text('created_by').references(() => users.id),
		createdAt: now('created_at')
	},
	(t) => [index('photos_person').on(t.personId)]
);

export const templates = sqliteTable('templates', {
	id: id(),
	name: text('name').notNull(),
	personType: text('person_type', { enum: ['student', 'staff'] }).notNull(),
	orientation: text('orientation', { enum: ['portrait', 'landscape'] }).notNull().default('portrait'),
	/** The template used for this person type. Exactly one per type once seeded. */
	isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
	front: text('front', { mode: 'json' }).$type<BadgeSide>().notNull(),
	back: text('back', { mode: 'json' }).$type<BadgeSide>(),
	/** Made-up person to preview this template with in the designer. */
	sample: text('sample', { mode: 'json' }).$type<PreviewPerson>(),
	updatedBy: text('updated_by').references(() => users.id),
	updatedAt: now('updated_at')
});

export const printJobs = sqliteTable(
	'print_jobs',
	{
		id: id(),
		personId: text('person_id')
			.notNull()
			.references(() => people.id),
		templateId: text('template_id')
			.notNull()
			.references(() => templates.id),
		printedBy: text('printed_by')
			.notNull()
			.references(() => users.id),
		printedAt: now('printed_at'),
		/** Badges printed together share a batch id. */
		batchId: text('batch_id'),
		reason: text('reason', { enum: ['new', 'replacement', 'reprint'] }).notNull()
	},
	(t) => [index('print_jobs_person').on(t.personId, t.printedAt), index('print_jobs_batch').on(t.batchId), index('print_jobs_printed_at').on(t.printedAt)]
);

export const users = sqliteTable(
	'users',
	{
		id: id(),
		entraOid: text('entra_oid').notNull(),
		name: text('name').notNull(),
		email: text('email'),
		role: text('role', { enum: ['admin', 'operator', 'viewer'] }).notNull(),
		buildings: text('buildings', { mode: 'json' }).$type<string[]>().notNull().default([]),
		lastLogin: integer('last_login', { mode: 'timestamp_ms' })
	},
	(t) => [uniqueIndex('users_entra_oid').on(t.entraOid)]
);

export const sessions = sqliteTable(
	'sessions',
	{
		/** HMAC of the cookie token. The token itself is never stored. */
		id: text('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
		createdAt: now('created_at')
	},
	(t) => [index('sessions_user').on(t.userId)]
);

export const auditLog = sqliteTable(
	'audit_log',
	{
		id: id(),
		userId: text('user_id').references(() => users.id),
		action: text('action').notNull(),
		target: text('target'),
		details: text('details', { mode: 'json' }).$type<Record<string, unknown>>(),
		createdAt: now('created_at')
	},
	(t) => [index('audit_log_created').on(t.createdAt)]
);

/** Extra fields every person can have (Homeroom, Locker, Bus…), managed by admins. */
export const customFields = sqliteTable(
	'custom_fields',
	{
		id: id(),
		name: text('name').notNull(),
		position: integer('position').notNull().default(0),
		/** Show as a column in the People list. */
		showInList: integer('show_in_list', { mode: 'boolean' }).notNull().default(false),
		createdAt: now('created_at')
	},
	(t) => [uniqueIndex('custom_fields_name').on(sql`lower(${t.name})`)]
);

/**
 * The district's buildings. People and operators refer to a building by its name
 * (renaming updates them), so only names on this list can be used.
 */
export const buildings = sqliteTable(
	'buildings',
	{
		id: id(),
		name: text('name').notNull(),
		/** For tight spots on a badge, e.g. "Jersey Shore HS". Blank means use the name. */
		shortName: text('short_name'),
		/** e.g. "JSHS". Blank means use the short name, then the name. */
		abbreviation: text('abbreviation'),
		createdAt: now('created_at')
	},
	(t) => [uniqueIndex('buildings_name').on(sql`lower(${t.name})`)]
);

/** Settings admins change in the app, one row each (see server/organization.ts). */
export const appSettings = sqliteTable('app_settings', {
	key: text('key').primaryKey(),
	value: text('value', { mode: 'json' }).$type<unknown>().notNull(),
	updatedBy: text('updated_by').references(() => users.id),
	updatedAt: now('updated_at')
});

export type Building = typeof buildings.$inferSelect;
export type Person = typeof people.$inferSelect;
export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;

export const importMappings = sqliteTable(
	'import_mappings',
	{
		id: id(),
		name: text('name').notNull(),
		mapping: text('mapping', { mode: 'json' })
			.$type<import('#lib/roster/mapping.ts').ImportMapping>()
			.notNull(),
		updatedBy: text('updated_by').references(() => users.id),
		updatedAt: now('updated_at')
	},
	(t) => [uniqueIndex('import_mappings_name').on(t.name)]
);

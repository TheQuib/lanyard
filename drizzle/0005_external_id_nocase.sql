DROP INDEX `people_external_id`;--> statement-breakpoint
CREATE UNIQUE INDEX `people_external_id` ON `people` (lower("external_id"));
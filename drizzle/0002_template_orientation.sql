ALTER TABLE `templates` ADD `orientation` text DEFAULT 'portrait' NOT NULL;--> statement-breakpoint
ALTER TABLE `templates` ADD `is_default` integer DEFAULT false NOT NULL;
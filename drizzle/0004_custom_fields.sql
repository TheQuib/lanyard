CREATE TABLE `custom_fields` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`show_in_list` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `custom_fields_name` ON `custom_fields` (lower("name"));--> statement-breakpoint
INSERT INTO `custom_fields` (`id`, `name`, `position`, `show_in_list`)
SELECT lower(hex(randomblob(16))), k, ROW_NUMBER() OVER (ORDER BY min(rowid)), 0
FROM (SELECT DISTINCT j.key AS k, people.rowid AS rowid FROM people, json_each(people.custom_fields) j)
GROUP BY lower(k);

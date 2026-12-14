CREATE TABLE `buildings` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`short_name` text,
	`abbreviation` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `buildings_name` ON `buildings` (lower("name"));--> statement-breakpoint
-- Start the list from every building already in use: on people and on operators' assignments.
INSERT OR IGNORE INTO `buildings` (`id`, `name`)
SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))), name
FROM (
	SELECT trim(`building`) AS name FROM `people` WHERE `building` IS NOT NULL AND trim(`building`) != ''
	UNION
	SELECT trim(j.value) FROM `users`, json_each(`users`.`buildings`) AS j WHERE trim(j.value) != ''
)
ORDER BY name;

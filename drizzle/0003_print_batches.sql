ALTER TABLE `print_jobs` ADD `batch_id` text;--> statement-breakpoint
CREATE INDEX `print_jobs_batch` ON `print_jobs` (`batch_id`);--> statement-breakpoint
CREATE INDEX `print_jobs_printed_at` ON `print_jobs` (`printed_at`);
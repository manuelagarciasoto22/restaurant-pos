ALTER TABLE `business_settings` ADD `backup_dir` text;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `backup_keep` integer DEFAULT 7 NOT NULL;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `auto_backup` integer DEFAULT true NOT NULL;
ALTER TABLE `business_settings` ADD `email` text;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `social` text;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `logo` text;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `logo_on_receipt` integer DEFAULT true NOT NULL;
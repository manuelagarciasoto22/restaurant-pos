CREATE TABLE `payment_methods` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`is_cash` integer DEFAULT false NOT NULL,
	`sort_order` integer NOT NULL,
	`is_active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`payment_method_id` text NOT NULL,
	`shift_id` text NOT NULL,
	`amount` integer NOT NULL,
	`received_amount` integer,
	`change_amount` integer DEFAULT 0 NOT NULL,
	`reference` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`payment_method_id`) REFERENCES `payment_methods`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`shift_id`) REFERENCES `cash_shifts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `payments_shift_id_idx` ON `payments` (`shift_id`);--> statement-breakpoint
CREATE INDEX `payments_order_id_idx` ON `payments` (`order_id`);--> statement-breakpoint
ALTER TABLE `business_settings` ADD `tax_enabled` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `tax_rate_bp` integer DEFAULT 1900 NOT NULL;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `tip_enabled` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `tip_rate_bp` integer DEFAULT 1000 NOT NULL;
ALTER TABLE `orders` ADD `voided_by` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `orders` ADD `void_authorized_by` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `orders` ADD `voided_at` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `void_reason` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `reopened_as` text;--> statement-breakpoint
ALTER TABLE `payments` ADD `refund_of` text;
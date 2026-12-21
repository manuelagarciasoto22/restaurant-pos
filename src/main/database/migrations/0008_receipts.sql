ALTER TABLE `business_settings` ADD `nit` text;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `phone` text;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `address` text;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `receipt_footer` text DEFAULT '¡Gracias por su visita!' NOT NULL;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `printer_name` text;--> statement-breakpoint
ALTER TABLE `business_settings` ADD `paper_width_mm` integer DEFAULT 80 NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `receipt_header` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `print_count` integer DEFAULT 0 NOT NULL;
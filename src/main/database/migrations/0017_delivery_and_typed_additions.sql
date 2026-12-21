PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_order_item_modifiers` (
	`id` text PRIMARY KEY NOT NULL,
	`order_item_id` text NOT NULL,
	`modifier_id` text,
	`name` text NOT NULL,
	`price` integer NOT NULL,
	FOREIGN KEY (`order_item_id`) REFERENCES `order_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`modifier_id`) REFERENCES `modifiers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_order_item_modifiers`("id", "order_item_id", "modifier_id", "name", "price") SELECT "id", "order_item_id", "modifier_id", "name", "price" FROM `order_item_modifiers`;--> statement-breakpoint
DROP TABLE `order_item_modifiers`;--> statement-breakpoint
ALTER TABLE `__new_order_item_modifiers` RENAME TO `order_item_modifiers`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `order_item_modifiers_item_idx` ON `order_item_modifiers` (`order_item_id`);--> statement-breakpoint
ALTER TABLE `orders` ADD `delivery_fee` integer DEFAULT 0 NOT NULL;
CREATE TABLE `cash_shifts` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text NOT NULL,
	`opened_by` text NOT NULL,
	`opened_at` text NOT NULL,
	`opening_amount` integer NOT NULL,
	`closed_by` text,
	`closed_at` text,
	`expected_cash` integer,
	`counted_cash` integer,
	`difference` integer,
	FOREIGN KEY (`opened_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`closed_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cash_shifts_one_open` ON `cash_shifts` (`status`) WHERE status = 'OPEN';--> statement-breakpoint
CREATE INDEX `cash_shifts_opened_at_idx` ON `cash_shifts` (`opened_at`);
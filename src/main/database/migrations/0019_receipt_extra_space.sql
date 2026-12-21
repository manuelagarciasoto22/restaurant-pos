ALTER TABLE `business_settings` ADD `receipt_extra_mm` integer DEFAULT 10 NOT NULL;--> statement-breakpoint
-- Businesses already printing (Los Helechos, Digital POS E200i) were losing the end
-- of their receipts: they start with 50 mm. New installations keep 10 mm.
UPDATE `business_settings` SET `receipt_extra_mm` = 50 WHERE `printer_name` IS NOT NULL;

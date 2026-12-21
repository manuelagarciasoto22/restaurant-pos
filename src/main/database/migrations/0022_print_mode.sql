ALTER TABLE `business_settings` ADD `print_mode` text DEFAULT 'escpos' NOT NULL;--> statement-breakpoint
-- Virtual printers (PDF, XPS, OneNote, fax) cannot take ESC/POS commands: they
-- keep printing through the Windows driver. Thermal printers print directly.
UPDATE `business_settings` SET `print_mode` = 'driver' WHERE lower(coalesce(`printer_name`, '')) LIKE '%pdf%' OR lower(coalesce(`printer_name`, '')) LIKE '%xps%' OR lower(coalesce(`printer_name`, '')) LIKE '%onenote%' OR lower(coalesce(`printer_name`, '')) LIKE '%fax%';

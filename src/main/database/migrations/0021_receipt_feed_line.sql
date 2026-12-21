-- The feed before the cut is now a printed line that drivers cannot squeeze out.
-- Values raised while it did not work (Los Helechos tried up to 150 mm) would now
-- waste paper: everyone starts again at 35 mm.
UPDATE `business_settings` SET `receipt_extra_mm` = 35;

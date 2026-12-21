-- The receipt extra space is now paper fed before the cut, printed inside the
-- receipt (drivers dropped the old blank page end). Values chosen for the old
-- meaning (10, 50, up to 150 mm) no longer fit: everyone starts at 35 mm.
UPDATE `business_settings` SET `receipt_extra_mm` = 35;

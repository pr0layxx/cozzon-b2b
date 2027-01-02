-- Existing storage keys, MIME types, sizes and URLs stay intact.
-- Unknown upload names remain NULL. The API falls back to the stored basename.
ALTER TABLE `Media`
    ADD COLUMN `original_filename` VARCHAR(255) NULL,
    ADD COLUMN `display_name` VARCHAR(255) NULL,
    ADD COLUMN `thumbnail_path` VARCHAR(191) NULL;

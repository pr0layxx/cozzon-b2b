CREATE TABLE `PrintQuote` (
    `id` VARCHAR(191) NOT NULL,
    `fingerprint` VARCHAR(191) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `phone` VARCHAR(30) NOT NULL,
    `designs` JSON NOT NULL,
    `total` INTEGER NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'NEW',
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `PrintQuote_fingerprint_key`(`fingerprint`),
    INDEX `PrintQuote_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `PrintQuote_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `PrintArtwork` (
    `id` VARCHAR(191) NOT NULL,
    `quoteId` VARCHAR(191) NOT NULL,
    `mime` VARCHAR(191) NOT NULL,
    `content` MEDIUMBLOB NOT NULL,
    INDEX `PrintArtwork_quoteId_idx`(`quoteId`),
    PRIMARY KEY (`id`),
    CONSTRAINT `PrintArtwork_quoteId_fkey` FOREIGN KEY (`quoteId`) REFERENCES `PrintQuote`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

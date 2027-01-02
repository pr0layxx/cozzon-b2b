# Media library operations

## Admin workflow

Open **Media library → Upload media**. Select multiple JPEG, PNG, WebP, MP4 or WebM files. Review the local previews and remove unwanted entries before uploading. Each file runs separately. The queue displays network progress, processing, optional publication and individual errors. Retry remaining keeps completed files and retries failed publication using the existing media ID. Closing the upload window releases temporary previews and cancels the remaining queue. A request already received by the API may have completed.

Keep artwork and proofs private. Publish only files intended for public use. Search by name, extension or stored format. Select a thumbnail to preview the full file. Use **Rename** to change the label, or clear the display name to restore the default. The original upload name stays in the detail view. Names can repeat. Use the media ID or preview to distinguish duplicates. Pickers in product and gallery editors have separate preview and select buttons.

A referenced file must be removed from its product, artwork, proof, website content or settings before deletion. Check draft and archived entries too. Published files must be unpublished before deletion. Cleanup runs in the existing worker.

## Upgrade an existing installation

Back up MySQL and the configured storage directory together. Stop the API and worker before regenerating Prisma on Windows. In the backend folder run:

```powershell
npm.cmd run db:migrate
npm.cmd run db:generate
npm.cmd run build
npm.cmd run media:backfill
```

Build the admin panel with `npm.cmd run build` in its own folder. Restart the local workspace. The new API and admin build must run together. No storefront settings or gallery data changes are necessary.

The additive migration introduces nullable labels and a thumbnail key. Existing columns for storage path, MIME type and bytes remain authoritative. The uploaded filename is a sanitized basename. Image processing stores WebP and video processing stores MP4 under independent UUIDs. Display names affect the library and lookup labels only. Changing one leaves all media IDs, storage paths and original URLs intact.

The backfill processes live files in small batches. It looks for explicit original filename metadata in media audit snapshots. When unavailable, original_filename stays NULL and the storage basename is displayed. Re-run the command after fixing missing files, permissions or FFmpeg configuration. It skips linked previews already on disk. It never alters the original media bytes. If a preview cannot be created, staff see an icon and can still try the full preview.

## API and access

- POST /api/v1/media accepts one multipart file per request. Images have an 8 MB and 25 megapixel limit. Staff video uploads accept MP4/WebM up to 25 MB, subject to the existing FFmpeg processing limits. Upload rate is 10 per minute.
- GET /api/v1/admin/media accepts q, page and limit. Results include filename, originalFilename, displayName, mime, bytes and thumbnailUrl. The response includes the filtered total.
- GET /api/v1/admin/lookups/media accepts q, selected, page and limit. Existing picker permissions and ownership rules apply.
- GET /api/v1/media/:id/thumbnail serves an authenticated 64×64 WebP. Clients resolve thumbnailUrl against their API base and send their existing bearer token. The picker uses authenticated requests only for visible thumbnails. Full video is fetched only on explicit preview.
- PATCH /api/v1/admin/media/:id accepts displayName (string or null) or the existing public flag. Media management requires media.manage. Only the uploading staff account may publish a private asset.
- DELETE /api/v1/media/:id requires media management permission. The transaction checks publication and business references. Soft deletion also hides the thumbnail, and the worker removes stored derivatives.
- GET /api/v1/media/:id, the existing storefront thumbnail parameters and video byte ranges remain supported.

The server needs Sharp and a working FFmpeg binary with the existing configured path. If using Nginx accelerated storage, include the thumbnails subdirectory under the same internal storage alias and grant the web server read access. Back up the thumbnail folder alongside originals, or regenerate missing previews after restoring storage.

Run the backend test suite with `npm.cmd test`. File label and search regression coverage is in tests/media-library.test.ts.

# Script image route alignment

Uploads: POST /api/v1/scripts/images/cover or /entry. Reads: GET /api/v1/scripts/images/:filename. Mount images before /api/v1/scripts so UUID id validation does not capture images. Limits and owner separation remain unchanged.

Legacy /api/script-images/:filename and /api/v1/script-images/:filename are read-only compatibility routes. POST/PUT/PATCH/DELETE on these old prefixes return 404. Stored local references are normalized on API output to the new path without rewriting database content. Validation accepts both legacy and new references. External URLs remain unchanged. Files stay in the same owner-keyed directory; no schema/migration or UUID identity change is included.

Restart the backend and verify existing seventh-passenger cover/scene/NPC images, upload a new image, save and reload.

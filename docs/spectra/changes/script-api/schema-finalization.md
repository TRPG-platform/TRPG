# Script schema finalization after dev sync

Implements review against AGENTS 12.2-12.4: scripts/script_favorites snake_case mappings, UUID columns, timestamptz(3), deletedAt and Restrict on ScriptFavorite.script. The dev generator and other teams' reserved sections are preserved. content is documented as chapters/scenes/actions/npcs whole-document JSON. Only the two unmerged script migration SQL files are removed. Generate their replacement with npm run db:migrate -w server -- --name align_scripts_schema against a NEW local database, then commit the generated migration with the schema. Never run this against the existing takoyaki_scripts database.

DELETE performs a timestamp update. Owner-scoped queries and writes filter deletedAt:null, including favorite lists and actions. Tests verify deleted rows remain stored, cannot be revived, disappear from pagination counts and favorites, and return 404. Existing serializer omits deletedAt from API DTOs. No export API exists.

The original database and owner-keyed images are backed up separately. The old non-UUID fuyumi-local owner must not be inserted in UUID columns. Use an agreed UUID in the new local test database; once account integration exists use the seeded account UUID. Image migration must copy the old owner's hash directory to the new owner's hash directory without deleting the original. No account relations are added before the account tables merge. Account-deletion handling and shared currentUser remain pending.

Validation: isolated fake-storage regression tests plus schema validation/client generation/TypeScript/lint; actual PostgreSQL migration and behavior checks must be completed on the new local database before merging.

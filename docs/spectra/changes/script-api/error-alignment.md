# Script error alignment

Reuse server/src/errors.ts verbatim from auth PR #128 commit 4e5647d56d5128967d3be1195ed605b45cccf024. Do not maintain a second error handler. The shared file is a dependency copied unchanged until integration.

Script CRUD and favorites validate UUIDs before storage access. Missing and other-owner scripts return the same 404 not-found response. Images use the same error envelope, preserving 413 and 415 with feature codes. Body parser errors are translated by feature middleware; malformed JSON uses the shared handler. Unknown routes use shared notFound.

Authentication, database singleton, pagination and schema alignment remain separate integration work.

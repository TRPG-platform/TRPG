# Shared database connection

Reuse db.ts and prisma.config.ts unchanged from PR #120. Script API receives the shared db singleton; routers keep dependency injection for isolated tests. The entry point loads server/.env before importing db. Database initialization stays inside the existing explicit local-script gate until authentication integration.

Use npm run db:generate -w server to regenerate the client, npm run db:migrate -w server for future reviewed schema changes, and npm run db:studio -w server for inspection. Server prebuild generates Prisma Client. The old prisma7.config.ts is replaced by Prisma's standard config filename.

This change does not run migrations, change schema, replace DATABASE_URL, or modify stored scripts/images. Existing dotenv/pg packages are retained to avoid unrelated lockfile changes; dependency cleanup is deferred. Verify the seventh-passenger script after restarting the backend. Authentication and schema alignment remain pending.

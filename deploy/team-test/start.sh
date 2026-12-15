set -eu
: "${TEAM_ACCOUNT_KEY:?Test account secret required}"
: "${DATABASE_URL:?Test database required}"
node -e 'if (!/^\/takoyaki_team_test(_[a-z0-9]+)?$/.test(new URL(process.env.DATABASE_URL).pathname)) throw Error("Expected team test database")'
(cd server && ../node_modules/.bin/prisma migrate deploy)
node deploy/team-test/seed.mjs
TEAM_TEST_ONLY=true PORT=3939 node server/dist/index.js &
exec caddy run --config deploy/team-test/Caddyfile --adapter caddyfile

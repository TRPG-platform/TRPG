set -eu
: "${TEAM_GATE_PASSWORD:?Team access password required}"
: "${TEAM_ACCOUNT_KEY:?Test account secret required}"
: "${DATABASE_URL:?Test database required}"
export TEAM_GATE_HASH="$(printf '%s' "$TEAM_GATE_PASSWORD" | caddy hash-password)"
node -e 'if (new URL(process.env.DATABASE_URL).pathname !== "/takoyaki_team_test") throw Error("Expected team test database")'
(cd server && ../node_modules/.bin/prisma migrate deploy)
node deploy/team-test/seed.mjs
PORT=3939 node server/dist/index.js &
exec caddy run --config deploy/team-test/Caddyfile --adapter caddyfile

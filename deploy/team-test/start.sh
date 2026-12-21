set -eu
: "${TEAM_ACCOUNT_KEY:?Test account secret required}"
: "${DATABASE_URL:?Test database required}"
node -e 'if (!/^\/takoyaki_team_test(_[a-z0-9]+)?$/.test(new URL(process.env.DATABASE_URL).pathname)) throw Error("Expected team test database")'
(cd server && ../node_modules/.bin/prisma migrate deploy)
node deploy/team-test/seed.mjs
TEAM_TEST_ONLY=true PORT=3939 node server/dist/index.js &
backend=$!
# 後端回應健康檢查後才啟動 Caddy：Caddy 一開 port，Render 就把請求送進來，
# 後端還沒好時這些請求會拿到 502（休眠叫醒時最明顯）。
until node -e 'fetch("http://127.0.0.1:3939/api/health").then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))'; do
  kill -0 "$backend" 2>/dev/null || { echo "後端啟動失敗" >&2; exit 1; }
  sleep 0.5
done
exec caddy run --config deploy/team-test/Caddyfile --adapter caddyfile

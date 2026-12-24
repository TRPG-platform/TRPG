# 正式站啟動：檢查設定 → 更新資料表 → 啟動後端 → 後端好了才對外開放。
# 不會建立任何測試帳號或測試劇本。
set -eu
: "${DATABASE_URL:?沒有設定 DATABASE_URL}"
# 登入後轉回網站、信裡的連結都用這個網址；沒填就用 Render 給的網址
export APP_URL="${APP_URL:-${RENDER_EXTERNAL_URL:-}}"
case "$APP_URL" in
  https://*) ;;
  *) echo "APP_URL 要填正式站的 https 網址" >&2; exit 1 ;;
esac
# 測試網站的資料庫有公開的測試帳號，不能拿來當正式站
case "$DATABASE_URL" in
  *takoyaki_team_test* | *takoyaki_integration_test*) echo "不能使用測試資料庫" >&2; exit 1 ;;
esac

(cd server && ../node_modules/.bin/prisma migrate deploy)

PORT=3939 node server/dist/index.js &
backend=$!
# 後端回應健康檢查後才啟動 Caddy：Caddy 一開 port，Render 就把請求送進來，
# 後端還沒好時這些請求會拿到 502。
until node -e 'fetch("http://127.0.0.1:3939/api/health").then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))'; do
  kill -0 "$backend" 2>/dev/null || { echo "後端啟動失敗" >&2; exit 1; }
  sleep 0.5
done
exec caddy run --config deploy/production/Caddyfile --adapter caddyfile

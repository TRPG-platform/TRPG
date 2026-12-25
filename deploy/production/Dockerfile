# 正式站（Render）。Caddy 負責前端畫面，並把 /api、/socket.io 轉給後端。
FROM caddy:2-alpine AS proxy

FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=proxy /usr/bin/caddy /usr/local/bin/caddy
WORKDIR /app
COPY . .
RUN npm ci && npm run build
ENV NODE_ENV=production
CMD ["sh", "deploy/production/start.sh"]

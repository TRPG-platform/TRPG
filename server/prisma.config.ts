import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma 設定（資料庫：PostgreSQL + Prisma）。
// Prisma CLI 不會自己讀 .env：有 server/.env 時用 Node 內建的 loadEnvFile 載入，不另外裝 dotenv。
// DATABASE_URL 的格式見 server/.env.example。
if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});

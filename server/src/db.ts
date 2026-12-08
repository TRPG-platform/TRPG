import { existsSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

// 共用的資料庫連線（PostgreSQL + Prisma）。
// 整個後端只建一個 PrismaClient，各功能的 API 都從這裡 import { db }。
// 連線字串來自 server/.env 的 DATABASE_URL（格式見 server/.env.example），
// 用 Node 內建的 loadEnvFile 載入，不另外裝 dotenv。
//
// Prisma 產生的型別只在 server 內部使用；API 回傳前轉成 shared/ 的共用型別。

if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');

export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

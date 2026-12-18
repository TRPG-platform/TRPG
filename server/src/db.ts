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

// Prisma 7 的 adapter-pg 執行時不看連線字串的 ?schema=（只有 migrate 會看），
// 不傳的話一律查 public；這裡讀出來交給 adapter，表才會跟 migrate 建在同一區。
const url = process.env.DATABASE_URL;
const schema = url ? (new URL(url).searchParams.get('schema') ?? undefined) : undefined;
const options = connectionOptions(schema);

/**
 * 每條連線開始時交給 PostgreSQL 的設定：
 * - 一律用 UTC。adapter-pg 讀時間欄位時會把時區丟掉、當成 UTC，
 *   資料庫預設時區不是 UTC 時（Windows 裝的 PostgreSQL 常是 Asia/Taipei），
 *   資料庫自動填的時間（DEFAULT CURRENT_TIMESTAMP，例如房間建立時間）讀出來會多 8 小時。
 * - 原生 SQL（$queryRaw／$executeRaw）不看上面的 schema，會照連線的 search_path 找表；
 *   不是 public 時也把 search_path 設成同一區，原生 SQL 才不會跑去 public。
 */
export function connectionOptions(schema?: string): string {
  const settings = ['-c TimeZone=UTC'];
  if (schema && schema !== 'public') settings.push(`-c search_path=${schema}`);
  return settings.join(' ');
}

export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url, options }, { schema }),
});

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { PrismaClient } from '../generated/prisma/client.js';
import { importScriptPackage } from './script-transfer.js';

// 新帳號自動加入的範例劇本（#362）。內容是劇本庫匯出的劇本包，要換範例時直接換掉這個檔案。
// src/scripts/ 和 dist/scripts/ 都在 server/ 底下兩層，所以兩邊算出來一樣。
const SAMPLE_FILE = fileURLToPath(new URL('../../assets/sample-scripts.json', import.meta.url));

/**
 * 把範例劇本複製到剛建立的帳號。只在建立帳號時呼叫一次，玩家刪掉後不會再出現。
 * 要在帳號存進資料庫之後呼叫；失敗時只留紀錄、不丟錯，註冊和登入照常完成。
 */
export async function addSampleScripts(
  prisma: PrismaClient,
  userId: string,
  { file = SAMPLE_FILE, root }: { file?: string; root?: string } = {},
): Promise<void> {
  try {
    const pack: unknown = JSON.parse(await readFile(file, 'utf8'));
    await importScriptPackage(prisma, userId, pack, root, 'published');
  } catch (error) {
    console.error('加入範例劇本失敗：', userId, error);
  }
}

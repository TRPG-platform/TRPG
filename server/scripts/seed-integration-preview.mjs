/* global process, fetch, console */
// 僅供本機整合預覽；不修改其他資料庫或既有使用者。
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import bcrypt from 'bcryptjs';
import { db } from '../dist/db.js';

const database = new URL(process.env.DATABASE_URL ?? '');
if (database.hostname !== '127.0.0.1' || database.pathname !== '/takoyaki_integration_test') {
  throw new Error('只允許使用本機 takoyaki_integration_test 資料庫');
}

const suffix = randomBytes(4).toString('hex');
const password = `Test${randomBytes(8).toString('hex')}9`;
const passwordHash = await bcrypt.hash(password, 10);
const accounts = [
  { email: `testgm${suffix}@example.test`, displayName: '測試 GM' },
  { email: `testpl${suffix}@example.test`, displayName: '測試玩家' },
];

try {
  for (const account of accounts) await db.user.create({ data: { ...account, passwordHash } });
  const login = await fetch('http://127.0.0.1:3001/api/v1/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: accounts[0].email, password }),
  });
  if (!login.ok) throw new Error('測試 GM 登入失敗');
  const cookie = login.headers.get('set-cookie')?.split(';')[0];
  if (!cookie) throw new Error('無法取得測試登入狀態');
  const fixture = await readFile(new URL('../../tests/fixtures/seventh-passenger.json', import.meta.url), 'utf8');
  const result = await fetch('http://127.0.0.1:3001/api/v1/scripts', {
    method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: fixture,
  });
  if (!result.ok) throw new Error(`測試劇本匯入失敗（HTTP ${result.status}）`);
  console.log('\n本機測試帳號（僅供此測試資料庫使用）：');
  console.log(`GM：${accounts[0].email}`);
  console.log(`玩家：${accounts[1].email}`);
  console.log(`共用測試密碼：${password}`);
  console.log('GM 的劇本庫已加入《第七位乘客》。');
} finally {
  await db.$disconnect();
}

// 測試資料（npm run db:seed -w server）。密碼見 docs/testing/test-account.md，兩個帳號都一樣。
// 已經有同一個 Email 就跳過，所以重跑不會出錯。
import bcrypt from 'bcryptjs';
import { db } from '../src/db.js';

const password = 'aaa123'; // 公開的共用測試密碼，不是真的密碼
const passwordHash = await bcrypt.hash(password, 10);

const accounts = [
  { email: '123456@gmail.com', displayName: '測試玩家', deletedAt: null },
  { email: 'deleted@takoyaki.tw', displayName: '已刪除帳號', deletedAt: new Date() },
];

for (const account of accounts) {
  await db.user.upsert({
    where: { email: account.email },
    update: {},
    create: { ...account, passwordHash },
  });
}
console.log(`測試帳號：${accounts.map((a) => a.email).join('、')}`);
await db.$disconnect();

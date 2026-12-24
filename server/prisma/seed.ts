// 測試資料（npm run db:seed -w server）。帳號和密碼見 docs/testing/test-account.md。
// 已經有同一個 Email 就跳過，所以重跑不會出錯；只有管理員帳號會確保身分是 admin。
import bcrypt from 'bcryptjs';
import { db } from '../src/db.js';
import { seedBlockedReason } from '../src/seedGuard.js';

// 放在最前面：不是自己電腦的資料庫就停下來，一筆都不寫
const blocked = seedBlockedReason(process.env.DATABASE_URL, process.env.NODE_ENV);
if (blocked) {
  console.error(`沒有建立測試資料：${blocked}。`);
  process.exit(1);
}

// 公開的共用測試密碼，不是真的密碼
const passwordHash = await bcrypt.hash('aaa123', 10);
const adminPasswordHash = await bcrypt.hash('takoyaki1', 10);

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

// 管理員測試帳號（管理後台 #256）：只存在開發用的資料庫；已經註冊過的話也改成管理員
const adminEmail = 'takoyaki@gmail.com';
await db.user.upsert({
  where: { email: adminEmail },
  update: { role: 'admin' },
  create: { email: adminEmail, displayName: '管理員', passwordHash: adminPasswordHash, role: 'admin' },
});

console.log(`測試帳號：${[...accounts.map((a) => a.email), `${adminEmail}（管理員）`].join('、')}`);
await db.$disconnect();

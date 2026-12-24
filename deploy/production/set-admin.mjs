/* global console, process */
// 設定正式站的管理員（管理後台 #256）。網站上不能把別人設成管理員，只能用這個指令。
// 在 Render 的 Shell 執行，那個人要先登入過網站一次：
//   node deploy/production/set-admin.mjs <信箱>            設成管理員
//   node deploy/production/set-admin.mjs <信箱> --revoke   撤銷
import { db } from '../../server/dist/db.js';

const [email, option] = process.argv.slice(2);

async function run() {
  if (!email?.includes('@') || (option !== undefined && option !== '--revoke')) {
    return '用法：node deploy/production/set-admin.mjs <信箱> [--revoke]';
  }
  const role = option === '--revoke' ? 'user' : 'admin';
  // 信箱一律存小寫；刪除過的帳號不能設定
  const { count } = await db.user.updateMany({
    where: { email: email.trim().toLowerCase(), deletedAt: null },
    data: { role },
  });
  if (count === 0) return '找不到這個帳號，請先用這個信箱登入網站一次。';
  console.log(role === 'admin' ? '已設成管理員，重新整理網站就能進後台。' : '已撤銷管理員。');
  return null;
}

try {
  const problem = await run();
  if (problem) {
    console.error(problem);
    process.exitCode = 1;
  }
} finally {
  await db.$disconnect();
}

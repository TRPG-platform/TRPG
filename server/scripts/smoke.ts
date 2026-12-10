// 7 支 API 自動測試：npm run smoke -w server
// 自己開一個後端（port 3099）→ 打 API 看狀態碼 → 關掉後端 → 刪掉這次測試建的資料。
// 用一個暫時帳號測註冊、猜錯 5 次、改密碼；測試帳號 123456@gmail.com 只登入再登出，密碼不會變。
// 注意：寄驗證碼／忘記密碼會用掉這台電腦 IP 的次數，測完會刪掉這次新增的紀錄。
import { spawn } from 'node:child_process';
import { db } from '../src/db.js';

const PORT = 3099;
const base = `http://localhost:${PORT}/api`;
const startedAt = new Date();
const email = `smoke${Date.now() % 100000}@example.com`;

let out = '';
const server = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
  env: { ...process.env, PORT: String(PORT) },
});
server.stdout.on('data', (d) => (out += d));
server.stderr.on('data', (d) => (out += d));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const results: string[] = [];
let failed = 0;
async function call(
  name: string,
  method: string,
  path: string,
  body: object | null,
  sid: string | null,
  expect: number,
) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(sid && { cookie: `sid=${sid}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const setCookie = res.headers.get('set-cookie') ?? '';
  const retry = res.headers.get('retry-after');
  const ok = res.status === expect;
  if (!ok) failed++;
  results.push(
    `${ok ? 'OK' : 'XX'}  ${name}：${res.status}${ok ? '' : `（應該是 ${expect}）${text}`}${retry ? `  Retry-After=${retry}` : ''}`,
  );
  return { sid: setCookie.match(/sid=([^;]*)/)?.[1] ?? null, setCookie };
}

try {
  for (let i = 0; i < 60 && !out.includes('localhost'); i++) await sleep(500);

  await call('health', 'GET', '/health', null, null, 200);

  // ① 登入 ② me ③ 登出
  await call('登入 格式錯', 'POST', '/v1/auth/login', { email: 'x', password: '' }, null, 400);
  await call(
    '登入 未註冊',
    'POST',
    '/v1/auth/login',
    { email: 'nobody1@example.com', password: 'a1' },
    null,
    401,
  );
  await call(
    '登入 已刪除',
    'POST',
    '/v1/auth/login',
    { email: 'deleted@takoyaki.tw', password: 'aaa123' },
    null,
    401,
  );
  const login = await call(
    '登入 測試帳號（大寫＋空白）',
    'POST',
    '/v1/auth/login',
    { email: ' 123456@GMAIL.com ', password: 'aaa123' },
    null,
    200,
  );
  const cookieOk =
    /HttpOnly/.test(login.setCookie) &&
    /SameSite=Lax/.test(login.setCookie) &&
    /Max-Age=604800/.test(login.setCookie);
  if (!cookieOk) failed++;
  results.push(`${cookieOk ? 'OK' : 'XX'}  cookie sid：HttpOnly、SameSite=Lax、7 天`);
  await call('me 有 cookie', 'GET', '/v1/auth/me', null, login.sid, 200);
  await call('me 沒 cookie', 'GET', '/v1/auth/me', null, null, 401);
  await call('登出', 'POST', '/v1/auth/logout', null, login.sid, 204);
  await call('me 登出後', 'GET', '/v1/auth/me', null, login.sid, 401);

  // ④ 寄驗證碼 ⑤ 註冊
  await call('寄碼 格式錯', 'POST', '/v1/auth/verification-codes', { email: 'abc@x.io' }, null, 400);
  await call(
    '寄碼 已註冊',
    'POST',
    '/v1/auth/verification-codes',
    { email: '123456@gmail.com' },
    null,
    409,
  );
  await call('寄碼 新 Email', 'POST', '/v1/auth/verification-codes', { email }, null, 204);
  await call('寄碼 60 秒內重寄', 'POST', '/v1/auth/verification-codes', { email }, null, 429);
  await sleep(300);
  const code = out.match(new RegExp(`\\[驗證碼\\] ${email}：(\\d{6})`))?.[1] ?? '';
  const reg = { email, displayName: '自動測試', password: 'abc123', passwordConfirm: 'abc123' };
  await call('註冊 欄位錯', 'POST', '/v1/auth/register', { email }, null, 400);
  await call(
    '註冊 驗證碼錯',
    'POST',
    '/v1/auth/register',
    { ...reg, verificationCode: code === '000000' ? '111111' : '000000' },
    null,
    400,
  );
  const reg201 = await call(
    '註冊 成功',
    'POST',
    '/v1/auth/register',
    { ...reg, verificationCode: code },
    null,
    201,
  );
  await call('me 註冊後', 'GET', '/v1/auth/me', null, reg201.sid, 200);
  await call(
    '註冊 同 Email',
    'POST',
    '/v1/auth/register',
    { ...reg, verificationCode: code },
    null,
    409,
  );

  // 登入次數限制
  for (let i = 1; i <= 5; i++)
    await call(`登入猜錯 ${i}`, 'POST', '/v1/auth/login', { email, password: 'wrong1' }, null, 401);
  await call('登入 第 6 次', 'POST', '/v1/auth/login', { email, password: 'abc123' }, null, 429);

  // ⑥ 忘記密碼 ⑦ 設新密碼
  await call('忘記密碼 格式錯', 'POST', '/v1/auth/password-resets', { email: 'x' }, null, 400);
  await call(
    '忘記密碼 沒註冊',
    'POST',
    '/v1/auth/password-resets',
    { email: 'nobody1@example.com' },
    null,
    202,
  );
  await call('忘記密碼', 'POST', '/v1/auth/password-resets', { email }, null, 202);
  await sleep(300);
  const token = out.match(/token=([A-Za-z0-9_-]+)/)?.[1] ?? '';
  const pw = { password: 'xyz789', passwordConfirm: 'xyz789' };
  await call(
    '設新密碼 密碼太弱',
    'PUT',
    '/v1/auth/password',
    { resetToken: token, password: 'abc', passwordConfirm: 'abc' },
    null,
    400,
  );
  await call('設新密碼 連結錯', 'PUT', '/v1/auth/password', { resetToken: 'bad', ...pw }, null, 400);
  await call('設新密碼 成功', 'PUT', '/v1/auth/password', { resetToken: token, ...pw }, null, 204);
  await call('設新密碼 連結重用', 'PUT', '/v1/auth/password', { resetToken: token, ...pw }, null, 400);
  await call('me 改密碼後舊登入', 'GET', '/v1/auth/me', null, reg201.sid, 401);
} finally {
  server.kill();
  console.log(results.join('\n'));
  const since = { createdAt: { gte: startedAt } };
  await db.user.deleteMany({ where: { email } });
  await db.loginAttempt.deleteMany({ where: { email } });
  await db.emailVerificationCode.deleteMany({ where: { email } });
  await db.verificationCodeSend.deleteMany({ where: since });
  await db.passwordResetRequest.deleteMany({ where: since });
  await db.$disconnect();
  console.log(
    failed
      ? `\n有 ${failed} 項沒過，後端輸出：\n${out}`
      : `\n全部 ${results.length} 項通過，測試資料已清掉。`,
  );
  process.exitCode = failed ? 1 : 0;
}

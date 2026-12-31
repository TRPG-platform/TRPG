// 完整檢查（代替 Postman 手測，約 1 分鐘）：npm run check:full -w server
// 比 smoke.ts 細：除了狀態碼，也看資料庫內容、過期、同時送出、IP 次數上限、資料表規則（CHECK／唯一）。
// 會改動測試資料（過期時間等）來模擬情境；只用 chk…@example.com 暫時帳號，測完全部刪掉。
// 測試帳號 123456@gmail.com 只登入、登出，密碼不會變。
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { db } from '../src/db.js';

const PORT = 3098;
const base = `http://localhost:${PORT}/api`;
const startedAt = new Date();
const tag = Date.now() % 100000;
const mk = (n: string) => `chk${n}${tag}@example.com`;
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let out = '';
const server = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
  env: { ...process.env, PORT: String(PORT) },
});
server.stdout.on('data', (d) => (out += d));
server.stderr.on('data', (d) => (out += d));

const lines: string[] = [];
let failed = 0;
let section = '';
function check(name: string, ok: boolean, detail = '') {
  if (!ok) failed++;
  lines.push(`${ok ? 'OK' : 'XX'}  [${section}] ${name}${ok ? '' : `  → ${detail}`}`);
}
// 測試腳本要讀各種 API 回應的任意欄位，body 用 any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Res = { status: number; body: any; headers: Headers; sid: string | null; setCookie: string };
async function call(
  method: string,
  path: string,
  body?: unknown,
  opt: { sid?: string | null; raw?: string; ua?: string } = {},
): Promise<Res> {
  const res = await fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(opt.sid && { cookie: `sid=${opt.sid}` }),
      ...(opt.ua && { 'user-agent': opt.ua }),
    },
    body: opt.raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const text = await res.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  const setCookie = res.headers.get('set-cookie') ?? '';
  return {
    status: res.status,
    body: json,
    headers: res.headers,
    sid: setCookie.match(/sid=([^;]*)/)?.[1] || null,
    setCookie,
  };
}
const expect = (name: string, r: Res, status: number, code?: string) =>
  check(
    name,
    r.status === status && (!code || r.body?.error?.code === code),
    `${r.status} ${JSON.stringify(r.body)}`,
  );
const near = (d: Date | null | undefined, target: number, tolMs = 5000) =>
  !!d && Math.abs(d.getTime() - target) < tolMs;
const codeFor = (email: string) =>
  [...out.matchAll(new RegExp(`\\[驗證碼\\] ${email}：(\\d{6})`, 'g'))].at(-1)?.[1] ?? '';
const tokenFor = (email: string) =>
  [
    ...out.matchAll(
      new RegExp(`\\[重設密碼\\] ${email}：/forgot-password\\?token=([A-Za-z0-9_-]+)`, 'g'),
    ),
  ].at(-1)?.[1] ?? '';
const isClearCookie = (sc: string) => /sid=;/.test(sc) && /Expires=Thu, 01 Jan 1970/.test(sc);
async function sendCode(email: string) {
  const r = await call('POST', '/v1/auth/verification-codes', { email });
  await sleep(150);
  return { r, code: codeFor(email) };
}
async function registerNew(email: string, password = 'abc123', displayName = '檢查用') {
  const { code } = await sendCode(email);
  return call('POST', '/v1/auth/register', {
    email,
    displayName,
    password,
    passwordConfirm: password,
    verificationCode: code,
  });
}
const resetIpCounters = async () => {
  await db.verificationCodeSend.deleteMany({ where: { createdAt: { gte: startedAt } } });
  await db.passwordResetRequest.deleteMany({ where: { createdAt: { gte: startedAt } } });
};

try {
  for (let i = 0; i < 60 && !out.includes('localhost'); i++) await sleep(500);

  // ===== 資料表結構 =====
  section = '資料表';
  const cols: { table_name: string; column_name: string }[] = await db.$queryRawUnsafe(
    `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`,
  );
  const got = (t: string) =>
    cols
      .filter((c) => c.table_name === t)
      .map((c) => c.column_name)
      .join(',');
  const want: Record<string, string> = {
    users: 'id,email,display_name,password_hash,avatar_url,created_at,updated_at,deleted_at,role,suspended_at',
    sessions: 'token_hash,id,user_id,user_agent,created_at,last_seen_at,expires_at',
    email_verification_codes: 'email,code_hash,attempts,sent_at,expires_at',
    password_resets: 'token_hash,user_id,created_at,expires_at,used_at',
    login_attempts: 'id,email,ip,created_at',
    verification_code_sends: 'id,ip,created_at',
    password_reset_requests: 'id,ip,created_at',
  };
  for (const [t, c] of Object.entries(want)) check(`${t} 欄位名稱跟預期一樣`, got(t) === c, got(t));
  const mustFail = async (name: string, sql: string, hint: string) => {
    try {
      await db.$executeRawUnsafe(sql);
      check(name, false, '應該被擋卻成功了');
    } catch (e) {
      check(name, String(e).includes(hint), String(e).slice(0, 200));
    }
  };
  await mustFail(
    'Email 有大寫會被擋（CHECK）',
    `INSERT INTO users (id, email, display_name, password_hash) VALUES (gen_random_uuid(), 'Upper${tag}@x.io','x','x')`,
    'users_email_check',
  );
  await mustFail(
    'Email 重複會被擋（唯一）',
    `INSERT INTO users (id, email, display_name, password_hash) VALUES (gen_random_uuid(), '123456@gmail.com','x','x')`,
    'users_email_key',
  );
  await mustFail(
    '刪除過的 Email 也不能再用',
    `INSERT INTO users (id, email, display_name, password_hash) VALUES (gen_random_uuid(), 'deleted@takoyaki.tw','x','x')`,
    'users_email_key',
  );
  await mustFail(
    '暱稱空的會被擋',
    `INSERT INTO users (id, email, display_name, password_hash) VALUES (gen_random_uuid(), 'n0${tag}@x.io','','x')`,
    'users_display_name_check',
  );
  await mustFail(
    '暱稱 21 字會被擋',
    `INSERT INTO users (id, email, display_name, password_hash) VALUES (gen_random_uuid(), 'n1${tag}@x.io',repeat('翎',21),'x')`,
    'users_display_name_check',
  );
  await mustFail(
    '驗證碼 Email 大寫會被擋',
    `INSERT INTO email_verification_codes (email, code_hash, expires_at) VALUES ('A${tag}@x.io','x',now())`,
    'email_verification_codes_email_check',
  );
  await mustFail(
    '猜錯次數不能是負的',
    `INSERT INTO email_verification_codes (email, code_hash, attempts, expires_at) VALUES ('a${tag}@x.io','x',-1,now())`,
    'email_verification_codes_attempts_check',
  );
  await mustFail(
    '登入紀錄 Email 大寫會被擋',
    `INSERT INTO login_attempts (email) VALUES ('A${tag}@x.io')`,
    'login_attempts_email_check',
  );
  await mustFail(
    '登入狀態要對到真的使用者',
    `INSERT INTO sessions (token_hash, id, user_id, expires_at) VALUES ('x${tag}', gen_random_uuid(), gen_random_uuid(), now())`,
    'sessions_user_id_fkey',
  );

  // ===== 一般 =====
  section = '一般';
  const h = await call('GET', '/health');
  check(
    'health 200、{ ok: true }',
    h.status === 200 && h.body?.ok === true,
    JSON.stringify(h.body),
  );
  check(
    '回應標頭沒有 X-Powered-By（不透露用 Express）',
    !h.headers.has('x-powered-by'),
    String(h.headers.get('x-powered-by')),
  );
  expect('不存在的網址 404', await call('GET', '/nope'), 404, 'not-found');
  expect(
    'body 不是 JSON → 400',
    await call('POST', '/v1/auth/login', undefined, { raw: '{bad' }),
    400,
    'validation',
  );

  // ===== ① 登入 =====
  section = '登入';
  const l400 = await call('POST', '/v1/auth/login', { email: 'x', password: '' });
  check(
    '格式錯 400，email／password 兩個欄位都有',
    l400.status === 400 &&
      !!l400.body?.error?.fields?.email &&
      !!l400.body?.error?.fields?.password,
    JSON.stringify(l400.body),
  );
  expect('沒送 body → 400', await call('POST', '/v1/auth/login'), 400, 'validation');
  expect(
    '未註冊 401',
    await call('POST', '/v1/auth/login', { email: 'nobody9@example.com', password: 'a1' }),
    401,
    'account-not-registered',
  );
  expect(
    '已刪除 401',
    await call('POST', '/v1/auth/login', { email: 'deleted@takoyaki.tw', password: 'aaa123' }),
    401,
    'account-deleted',
  );
  expect(
    '密碼錯 401',
    await call('POST', '/v1/auth/login', { email: '123456@gmail.com', password: 'wrong9' }),
    401,
    'invalid-credentials',
  );
  const la = await db.loginAttempt.findMany({
    where: { email: '123456@gmail.com', createdAt: { gte: startedAt } },
  });
  check(
    '猜錯有記一筆（小寫 Email、有 IP）',
    la.length === 1 && !!la[0].ip,
    JSON.stringify(la, (_k, v) => (typeof v === 'bigint' ? String(v) : v)),
  );
  const longUa = 'U'.repeat(600);
  const lok = await call(
    'POST',
    '/v1/auth/login',
    { email: ' 123456@GMAIL.com ', password: 'aaa123' },
    { ua: longUa },
  );
  check('大寫＋空白登入 200', lok.status === 200, JSON.stringify(lok.body));
  check(
    '回傳欄位剛好 6 個（沒有密碼雜湊）',
    JSON.stringify(Object.keys(lok.body ?? {}).sort()) ===
      JSON.stringify(['avatarUrl', 'createdAt', 'displayName', 'email', 'id', 'isAdmin']),
    JSON.stringify(lok.body),
  );
  check(
    'email 回小寫、createdAt 是 ISO 字串',
    lok.body?.email === '123456@gmail.com' && /^\d{4}-\d\d-\d\dT.*Z$/.test(lok.body?.createdAt),
    JSON.stringify(lok.body),
  );
  check(
    'cookie：sid、HttpOnly、SameSite=Lax、Path=/、7 天',
    !!lok.sid &&
      /HttpOnly/.test(lok.setCookie) &&
      /SameSite=Lax/.test(lok.setCookie) &&
      /Path=\//.test(lok.setCookie) &&
      /Max-Age=604800/.test(lok.setCookie),
    lok.setCookie,
  );
  const s1 = await db.session.findUnique({ where: { tokenHash: sha(lok.sid ?? '') } });
  check(
    '資料庫存的是 token 雜湊，不是原文',
    !!s1 && !(await db.session.findUnique({ where: { tokenHash: lok.sid ?? '' } })),
  );
  check(
    'session：7 天後過期、有 id、last_seen_at',
    !!s1 && near(s1.expiresAt, Date.now() + 7 * 864e5) && !!s1.id && !!s1.lastSeenAt,
  );
  check('User-Agent 截到 500 字', s1?.userAgent?.length === 500, String(s1?.userAgent?.length));
  check(
    '登入成功後猜錯紀錄清掉',
    (await db.loginAttempt.count({ where: { email: '123456@gmail.com' } })) === 0,
  );

  // ===== ② me =====
  section = '我是誰';
  expect('沒 cookie 401', await call('GET', '/v1/auth/me'), 401, 'unauthorized');
  const bad = await call('GET', '/v1/auth/me', undefined, { sid: 'garbage' });
  check(
    '亂打的 cookie 401，並清掉 cookie',
    bad.status === 401 && isClearCookie(bad.setCookie),
    bad.setCookie,
  );
  expect(
    '編碼壞掉的 cookie（sid=%E0）401，不是 500',
    await call('GET', '/v1/auth/me', undefined, { sid: '%E0' }),
    401,
    'unauthorized',
  );
  await db.session.update({
    where: { tokenHash: sha(lok.sid!) },
    data: { expiresAt: new Date(Date.now() + 864e5), lastSeenAt: new Date(Date.now() - 3600e3) },
  });
  const me = await call('GET', '/v1/auth/me', undefined, { sid: lok.sid });
  const s2 = await db.session.findUnique({ where: { tokenHash: sha(lok.sid!) } });
  check(
    '有 cookie 200，欄位跟登入一樣',
    me.status === 200 && JSON.stringify(me.body) === JSON.stringify(lok.body),
    JSON.stringify(me.body),
  );
  check(
    'expires_at 延到 7 天後、last_seen_at 更新成現在',
    near(s2?.expiresAt, Date.now() + 7 * 864e5) && near(s2?.lastSeenAt, Date.now()),
  );
  check('cookie 也重設 7 天', /Max-Age=604800/.test(me.setCookie), me.setCookie);
  await db.session.update({
    where: { tokenHash: sha(lok.sid!) },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  const exp = await call('GET', '/v1/auth/me', undefined, { sid: lok.sid });
  check(
    '登入狀態過期 → 401＋清 cookie',
    exp.status === 401 && isClearCookie(exp.setCookie),
    `${exp.status} ${exp.setCookie}`,
  );
  await db.session.update({
    where: { tokenHash: sha(lok.sid!) },
    data: { expiresAt: new Date(Date.now() + 864e5) },
  });

  // 帳號被刪除的人，舊 cookie 不能用
  const delEmail = mk('del');
  const delReg = await registerNew(delEmail);
  await db.user.update({ where: { email: delEmail }, data: { deletedAt: new Date() } });
  expect(
    '帳號被刪除後 /me 401',
    await call('GET', '/v1/auth/me', undefined, { sid: delReg.sid }),
    401,
    'unauthorized',
  );

  // ===== ③ 登出 =====
  section = '登出';
  const lo0 = await call('POST', '/v1/auth/logout');
  check('沒登入也 204', lo0.status === 204);
  const lo = await call('POST', '/v1/auth/logout', undefined, { sid: lok.sid });
  check(
    '登出 204、清 cookie、資料庫那筆刪掉',
    lo.status === 204 &&
      isClearCookie(lo.setCookie) &&
      !(await db.session.findUnique({ where: { tokenHash: sha(lok.sid!) } })),
    lo.setCookie,
  );
  expect('登出後 /me 401', await call('GET', '/v1/auth/me', undefined, { sid: lok.sid }), 401);

  // ===== ④ 寄驗證碼 =====
  section = '寄驗證碼';
  for (const [name, email] of [
    ['格式錯', 'abc'],
    ['@ 前面少於 6 字', 'abc@x.io'],
    ['@ 前面多於 30 字', `${'a'.repeat(31)}@x.io`],
    ['不是字串', 123],
  ] as const) {
    expect(
      `${name} 400`,
      await call('POST', '/v1/auth/verification-codes', { email }),
      400,
      'validation',
    );
  }
  expect(
    '已註冊（大寫也算）409',
    await call('POST', '/v1/auth/verification-codes', { email: '123456@GMAIL.COM' }),
    409,
    'email-taken',
  );
  expect(
    '已刪除的 Email 409',
    await call('POST', '/v1/auth/verification-codes', { email: 'deleted@takoyaki.tw' }),
    409,
    'email-taken',
  );
  const vEmail = mk('v');
  const sendsBefore = await db.verificationCodeSend.count();
  const v1 = await sendCode(`  ${vEmail.toUpperCase()}  `);
  const row1 = await db.emailVerificationCode.findUnique({ where: { email: vEmail } });
  check('新 Email 204，存小寫', v1.r.status === 204 && !!row1, `${v1.r.status}`);
  check(
    '驗證碼 6 位數印在終端機、資料庫只存 bcrypt',
    /^\d{6}$/.test(codeFor(vEmail)) && /^\$2[aby]\$10\$/.test(row1?.codeHash ?? ''),
  );
  check(
    'attempts 0、10 分鐘後過期',
    row1?.attempts === 0 && near(row1?.expiresAt, Date.now() + 10 * 60e3),
  );
  check('寄出紀錄 +1', (await db.verificationCodeSend.count()) === sendsBefore + 1);
  const v2 = await call('POST', '/v1/auth/verification-codes', { email: vEmail });
  const ra = Number(v2.headers.get('retry-after'));
  check(
    '60 秒內重寄 429＋Retry-After 1–60',
    v2.status === 429 && v2.body?.error?.code === 'rate-limited' && ra >= 1 && ra <= 60,
    `${v2.status} ${ra}`,
  );
  check('被擋的不算寄出', (await db.verificationCodeSend.count()) === sendsBefore + 1);
  await db.emailVerificationCode.update({
    where: { email: vEmail },
    data: { sentAt: new Date(Date.now() - 61e3), attempts: 3 },
  });
  const oldHash = row1?.codeHash;
  const v3 = await sendCode(vEmail);
  const row3 = await db.emailVerificationCode.findUnique({ where: { email: vEmail } });
  check(
    '超過 60 秒可以重寄：覆蓋、attempts 歸零',
    v3.r.status === 204 &&
      row3?.attempts === 0 &&
      row3?.codeHash !== oldHash &&
      near(row3?.sentAt, Date.now()),
    `${v3.r.status} ${row3?.attempts}`,
  );
  check(
    '一個 Email 只有一筆',
    (await db.emailVerificationCode.count({ where: { email: vEmail } })) === 1,
  );
  // 同時送 5 個：只能成功 1 個
  const cEmail = mk('c');
  const par = await Promise.all(
    [1, 2, 3, 4, 5].map(() => call('POST', '/v1/auth/verification-codes', { email: cEmail })),
  );
  const parS = par
    .map((r) => r.status)
    .sort()
    .join(',');
  check('同時寄 5 次 → 1 個 204、4 個 429', parS === '204,429,429,429,429', parS);
  // 同一個 IP 1 小時 30 封
  await resetIpCounters();
  const ipRes: number[] = [];
  for (let i = 0; i < 31; i++)
    ipRes.push((await call('POST', '/v1/auth/verification-codes', { email: mk(`ip${i}x`) })).status);
  const ipNext = await call('POST', '/v1/auth/verification-codes', { email: mk('ip99x') });
  const ipRa = Number(ipNext.headers.get('retry-after'));
  check(
    '同 IP 前 30 封 204、第 31 封起 429',
    ipRes.slice(0, 30).every((s) => s === 204) && ipRes[30] === 429 && ipNext.status === 429,
    ipRes.join(','),
  );
  check('IP 擋下的 Retry-After 約 3600 秒', ipRa > 3500 && ipRa <= 3600, String(ipRa));
  await resetIpCounters();

  // ===== ⑤ 註冊 =====
  section = '註冊';
  const all = await call('POST', '/v1/auth/register', {});
  check(
    '全部沒填 400，5 個欄位裡有 4 個錯誤一次回',
    all.status === 400 &&
      ['email', 'displayName', 'password', 'verificationCode'].every(
        (k) => all.body?.error?.fields?.[k],
      ),
    JSON.stringify(all.body),
  );
  const rEmail = mk('r');
  const good = {
    email: rEmail,
    displayName: '🐙'.repeat(20),
    password: 'abc123',
    passwordConfirm: 'abc123',
    verificationCode: '000000',
  };
  const field = async (name: string, patch: object, key: string) => {
    const r = await call('POST', '/v1/auth/register', { ...good, ...patch });
    check(name, r.status === 400 && !!r.body?.error?.fields?.[key], JSON.stringify(r.body));
  };
  await field('暱稱 21 字 400', { displayName: 'a'.repeat(21) }, 'displayName');
  await field('暱稱只有空白 400', { displayName: '   ' }, 'displayName');
  await field('密碼沒數字 400', { password: 'abcdef', passwordConfirm: 'abcdef' }, 'password');
  await field('密碼 5 字 400', { password: 'abc12', passwordConfirm: 'abc12' }, 'password');
  await field(
    '密碼超過 72 位元組 400',
    { password: 'a1' + '翎'.repeat(24), passwordConfirm: 'a1' + '翎'.repeat(24) },
    'password',
  );
  await field('兩次密碼不一樣 400', { passwordConfirm: 'abc124' }, 'passwordConfirm');
  await field('驗證碼不是 6 位數 400', { verificationCode: '12345' }, 'verificationCode');
  const noCode = await call('POST', '/v1/auth/register', good);
  check(
    '沒寄過驗證碼 → 已失效',
    noCode.status === 400 &&
      noCode.body?.error?.fields?.verificationCode === '驗證碼已失效，請重新寄送',
    JSON.stringify(noCode.body),
  );
  const { code: rCode } = await sendCode(rEmail);
  const wrong = rCode === '000000' ? '111111' : '000000';
  const w1 = await call('POST', '/v1/auth/register', { ...good, verificationCode: wrong });
  check(
    '驗證碼錯 → 不正確，attempts +1',
    w1.body?.error?.fields?.verificationCode === '驗證碼不正確' &&
      (await db.emailVerificationCode.findUnique({ where: { email: rEmail } }))?.attempts === 1,
    JSON.stringify(w1.body),
  );
  for (let i = 0; i < 4; i++)
    await call('POST', '/v1/auth/register', { ...good, verificationCode: wrong });
  const w6 = await call('POST', '/v1/auth/register', { ...good, verificationCode: rCode });
  check(
    '猜錯 5 次後就算對也失效',
    w6.body?.error?.fields?.verificationCode === '驗證碼已失效，請重新寄送',
    JSON.stringify(w6.body),
  );
  await db.emailVerificationCode.update({
    where: { email: rEmail },
    data: { sentAt: new Date(Date.now() - 61e3) },
  });
  const { code: rCode2 } = await sendCode(rEmail);
  await db.emailVerificationCode.update({
    where: { email: rEmail },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  const ex = await call('POST', '/v1/auth/register', { ...good, verificationCode: rCode2 });
  check(
    '驗證碼過期 → 已失效',
    ex.body?.error?.fields?.verificationCode === '驗證碼已失效，請重新寄送',
    JSON.stringify(ex.body),
  );
  await db.emailVerificationCode.update({
    where: { email: rEmail },
    data: { sentAt: new Date(Date.now() - 61e3) },
  });
  const { code: rCode3 } = await sendCode(rEmail);
  const ok = await call('POST', '/v1/auth/register', {
    ...good,
    email: ` ${rEmail.toUpperCase()} `,
    displayName: `  ${good.displayName}  `,
    verificationCode: rCode3,
    role: 'admin', // 偷塞角色：後端不能理它
    id: '00000000-0000-0000-0000-000000000000', // 偷塞 id：一樣不能理
  });
  check(
    '註冊成功 201＋cookie',
    ok.status === 201 && !!ok.sid && /HttpOnly/.test(ok.setCookie),
    JSON.stringify(ok.body),
  );
  const u = await db.user.findUnique({ where: { email: rEmail } });
  check(
    '存小寫 Email、暱稱去空白、20 個 emoji 存得進去',
    !!u && u.displayName === good.displayName && ok.body?.email === rEmail,
    JSON.stringify(ok.body),
  );
  check(
    'body 偷塞 role、id 沒效：回傳沒有 role，id 是資料庫自己產生的',
    !!u &&
      !('role' in (ok.body ?? {})) &&
      ok.body?.id === u.id &&
      u.id !== '00000000-0000-0000-0000-000000000000',
    JSON.stringify(ok.body),
  );
  check('密碼存 bcrypt 雜湊', /^\$2[aby]\$10\$/.test(u?.passwordHash ?? ''));
  check(
    '驗證碼那筆刪掉、建了 1 個登入狀態',
    !(await db.emailVerificationCode.findUnique({ where: { email: rEmail } })) &&
      (await db.session.count({ where: { userId: u?.id } })) === 1,
  );
  expect('註冊完 /me 200', await call('GET', '/v1/auth/me', undefined, { sid: ok.sid }), 200);
  expect(
    '同 Email 再註冊 409',
    await call('POST', '/v1/auth/register', { ...good, verificationCode: rCode3 }),
    409,
    'email-taken',
  );
  // 兩個請求同時用同一個驗證碼註冊
  const pEmail = mk('p');
  const { code: pCode } = await sendCode(pEmail);
  const pBody = { ...good, email: pEmail, verificationCode: pCode };
  const pr = await Promise.all([
    call('POST', '/v1/auth/register', pBody),
    call('POST', '/v1/auth/register', pBody),
  ]);
  const prS = pr
    .map((r) => r.status)
    .sort()
    .join(',');
  check(
    '同時註冊兩次 → 1 個 201，另一個 400 或 409',
    ['201,400', '201,409'].includes(prS) &&
      (await db.user.count({ where: { email: pEmail } })) === 1,
    prS,
  );

  // ===== 登入次數限制 =====
  section = '登入次數';
  for (let i = 0; i < 4; i++)
    await call('POST', '/v1/auth/login', { email: rEmail, password: 'wrong1' });
  expect(
    '錯 4 次後還能登入',
    await call('POST', '/v1/auth/login', { email: rEmail, password: 'abc123' }),
    200,
  );
  check('登入成功後紀錄清掉', (await db.loginAttempt.count({ where: { email: rEmail } })) === 0);
  const fails: number[] = [];
  for (let i = 0; i < 5; i++)
    fails.push(
      (await call('POST', '/v1/auth/login', { email: rEmail.toUpperCase(), password: 'wrong1' }))
        .status,
    );
  const l6 = await call('POST', '/v1/auth/login', { email: rEmail, password: 'abc123' });
  const l6ra = Number(l6.headers.get('retry-after'));
  check(
    '再錯 5 次都 401（大寫 Email 也算同一個）',
    fails.every((s) => s === 401),
    fails.join(','),
  );
  check(
    '第 6 次就算密碼對也 429，Retry-After 約 900',
    l6.status === 429 && l6ra > 880 && l6ra <= 900,
    `${l6.status} ${l6ra}`,
  );
  check(
    '被擋那次不記錄（還是 5 筆）',
    (await db.loginAttempt.count({ where: { email: rEmail } })) === 5,
  );
  await db.loginAttempt.updateMany({
    where: { email: rEmail },
    data: { createdAt: new Date(Date.now() - 16 * 60e3) },
  });
  expect(
    '15 分鐘過後可以登入',
    await call('POST', '/v1/auth/login', { email: rEmail, password: 'abc123' }),
    200,
  );

  // ===== ⑥ 忘記密碼 =====
  section = '忘記密碼';
  expect(
    '格式錯 400',
    await call('POST', '/v1/auth/password-resets', { email: 'x' }),
    400,
    'validation',
  );
  const resetsBefore = await db.passwordReset.count();
  const reqBefore = await db.passwordResetRequest.count();
  const pn = await call('POST', '/v1/auth/password-resets', { email: 'nobody9@example.com' });
  const pd = await call('POST', '/v1/auth/password-resets', { email: 'deleted@takoyaki.tw' });
  check(
    '沒註冊、已刪除都回 202，不產生連結',
    pn.status === 202 && pd.status === 202 && (await db.passwordReset.count()) === resetsBefore,
  );
  check('但每次請求都有記（+2）', (await db.passwordResetRequest.count()) === reqBefore + 2);
  const p1 = await call('POST', '/v1/auth/password-resets', { email: ` ${rEmail.toUpperCase()} ` });
  await sleep(150);
  const tok1 = tokenFor(rEmail);
  const pr1 = await db.passwordReset.findUnique({ where: { tokenHash: sha(tok1) } });
  check(
    '有帳號 202，終端機印連結、資料庫存雜湊、1 小時後過期',
    p1.status === 202 && !!tok1 && !!pr1 && near(pr1.expiresAt, Date.now() + 3600e3) && !pr1.usedAt,
  );
  const p2 = await call('POST', '/v1/auth/password-resets', { email: rEmail });
  check(
    '60 秒內再請求：202，但不產生新連結',
    p2.status === 202 && (await db.passwordReset.count({ where: { userId: u!.id } })) === 1,
  );
  await resetIpCounters();
  const rq: number[] = [];
  for (let i = 0; i < 11; i++)
    rq.push((await call('POST', '/v1/auth/password-resets', { email: 'nobody9@example.com' })).status);
  const rq11 = await call('POST', '/v1/auth/password-resets', { email: 'nobody9@example.com' });
  check(
    '同 IP 前 10 次 202、第 11 次起 429＋Retry-After',
    rq.slice(0, 10).every((s) => s === 202) &&
      rq[10] === 429 &&
      Number(rq11.headers.get('retry-after')) > 3500,
    rq.join(','),
  );
  await resetIpCounters();

  // ===== ⑦ 設新密碼 =====
  section = '設新密碼';
  const put = (b: object) => call('PUT', '/v1/auth/password', b);
  const pw = { password: 'xyz789', passwordConfirm: 'xyz789' };
  const weak = await put({ resetToken: tok1, password: 'abc', passwordConfirm: 'abc' });
  check('密碼太弱 400 password', weak.status === 400 && !!weak.body?.error?.fields?.password);
  const mis = await put({ resetToken: tok1, password: 'xyz789', passwordConfirm: 'xyz788' });
  check(
    '兩次不一樣 400 passwordConfirm',
    mis.status === 400 && !!mis.body?.error?.fields?.passwordConfirm,
  );
  expect('沒帶 token 400', await put(pw), 400, 'reset-link-invalid');
  expect('亂打的 token 400', await put({ resetToken: 'bad', ...pw }), 400, 'reset-link-invalid');
  await db.passwordReset.update({
    where: { tokenHash: sha(tok1) },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  expect('連結過期 400', await put({ resetToken: tok1, ...pw }), 400, 'reset-link-invalid');
  check(
    '過期失敗後連結沒被標記用過',
    !(await db.passwordReset.findUnique({ where: { tokenHash: sha(tok1) } }))?.usedAt,
  );
  await db.passwordReset.update({
    where: { tokenHash: sha(tok1) },
    data: { expiresAt: new Date(Date.now() + 3600e3) },
  });
  // 先多登入一台，等一下看會不會全部登出
  const second = await call('POST', '/v1/auth/login', { email: rEmail, password: 'abc123' });
  const before = await db.user.findUnique({ where: { id: u!.id } });
  await sleep(20);
  const done = await put({ resetToken: tok1, ...pw });
  const after = await db.user.findUnique({ where: { id: u!.id } });
  check(
    '成功 204＋清 cookie',
    done.status === 204 && isClearCookie(done.setCookie),
    `${done.status} ${JSON.stringify(done.body)}`,
  );
  check(
    '連結標記用過、密碼雜湊換掉、updated_at 更新',
    !!(await db.passwordReset.findUnique({ where: { tokenHash: sha(tok1) } }))?.usedAt &&
      after?.passwordHash !== before?.passwordHash &&
      after!.updatedAt > before!.updatedAt,
  );
  check('這個帳號全部裝置登出', (await db.session.count({ where: { userId: u!.id } })) === 0);
  expect('舊 cookie /me 401', await call('GET', '/v1/auth/me', undefined, { sid: second.sid }), 401);
  expect('同一個連結再用 400', await put({ resetToken: tok1, ...pw }), 400, 'reset-link-invalid');
  expect(
    '舊密碼登入 401',
    await call('POST', '/v1/auth/login', { email: rEmail, password: 'abc123' }),
    401,
    'invalid-credentials',
  );
  expect(
    '新密碼登入 200',
    await call('POST', '/v1/auth/login', { email: rEmail, password: 'xyz789' }),
    200,
  );
  // 同一個連結同時用兩次
  await db.passwordReset.updateMany({
    where: { userId: u!.id },
    data: { createdAt: new Date(Date.now() - 61e3) },
  });
  await call('POST', '/v1/auth/password-resets', { email: rEmail });
  await sleep(150);
  const tok2 = tokenFor(rEmail);
  const both = await Promise.all([
    put({ resetToken: tok2, password: 'qwe456', passwordConfirm: 'qwe456' }),
    put({ resetToken: tok2, password: 'asd456', passwordConfirm: 'asd456' }),
  ]);
  const bothS = both
    .map((r) => r.status)
    .sort()
    .join(',');
  check(
    '同一個連結同時用兩次 → 1 個 204、1 個 400',
    tok2 !== tok1 && bothS === '204,400',
    `${bothS} ${tok2 === tok1}`,
  );
  // 帳號被刪除後連結失效
  await db.passwordReset.updateMany({
    where: { userId: u!.id },
    data: { createdAt: new Date(Date.now() - 61e3) },
  });
  await call('POST', '/v1/auth/password-resets', { email: rEmail });
  await sleep(150);
  const tok3 = tokenFor(rEmail);
  await db.user.update({ where: { id: u!.id }, data: { deletedAt: new Date() } });
  expect(
    '帳號刪除後連結失效 400',
    await put({ resetToken: tok3, ...pw }),
    400,
    'reset-link-invalid',
  );

  section = '後端';
  check(
    '後端終端機沒有錯誤訊息',
    !/Error|錯誤|500/.test(out.replace(/\[驗證碼\].*|\[重設密碼\].*/g, '')),
    out.slice(0, 500),
  );
} catch (e) {
  failed++;
  lines.push(`XX  [${section}] 腳本中斷：${String(e)}`);
} finally {
  server.kill();
  // 清掉這次建的資料
  const emails = { contains: `${tag}@example.com` };
  await db.user.deleteMany({ where: { email: emails } });
  await db.emailVerificationCode.deleteMany({ where: { email: emails } });
  await db.loginAttempt.deleteMany({ where: { createdAt: { gte: startedAt } } });
  await resetIpCounters();
  await db.session.deleteMany({ where: { createdAt: { gte: startedAt } } });
  const left = {
    users: await db.user.count(),
    sessions: await db.session.count(),
    codes: await db.emailVerificationCode.count(),
    resets: await db.passwordReset.count(),
    attempts: await db.loginAttempt.count(),
    sends: await db.verificationCodeSend.count(),
    resetReqs: await db.passwordResetRequest.count(),
  };
  await db.$disconnect();
  console.log(lines.join('\n'));
  console.log(`\n共 ${lines.length} 項，失敗 ${failed} 項。清完剩下：${JSON.stringify(left)}`);
}

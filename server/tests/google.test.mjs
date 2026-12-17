/* global console, process, Response, URL, URLSearchParams */
// Google 登入（#207）：不連 Google、不用資料庫，fetch 換成假的回應
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STATE_COOKIE,
  checkState,
  displayNameFrom,
  fetchGoogleProfile,
  googleAuthUrl,
  readGoogleConfig,
  startState,
} from '../src/auth/google.ts';

const CONFIG = {
  clientId: 'fake-client-id',
  clientSecret: 'fake-secret',
  redirectUri: 'http://localhost:5173/api/v1/auth/google/callback',
};

// 換掉環境變數，測完還原
function withEnv(env, action) {
  const names = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI', 'APP_URL'];
  const old = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  for (const name of names) delete process.env[name];
  Object.assign(process.env, env);
  try {
    return action();
  } finally {
    for (const name of names) {
      if (old[name] === undefined) delete process.env[name];
      else process.env[name] = old[name];
    }
  }
}

// 假的 res：記下設了／清了哪些 cookie
function fakeRes() {
  const res = { set: [], cleared: [] };
  res.cookie = (name, value, options) => res.set.push({ name, value, options });
  res.clearCookie = (name, options) => res.cleared.push({ name, options });
  return res;
}

// 換掉 fetch 和 console.error，依序回傳 replies；測完還原
async function withFetch(replies, action) {
  const old = { fetch: globalThis.fetch, error: console.error };
  const seen = { calls: [], errors: [] };
  globalThis.fetch = async (url, init) => {
    seen.calls.push({ url, init });
    const reply = replies.shift();
    if (!reply) throw new Error('不應該再連網路');
    return reply();
  };
  console.error = (line) => seen.errors.push(line);
  try {
    seen.result = await action();
  } catch (err) {
    seen.error = err;
  } finally {
    globalThis.fetch = old.fetch;
    console.error = old.error;
  }
  return seen;
}

const json =
  (body, status = 200) =>
  () =>
    new Response(JSON.stringify(body), { status });
const TOKEN_OK = json({ access_token: 'fake-access-token', id_token: 'x' });
const USER_OK = json({
  sub: '1234567890',
  email: 'Player@Gmail.com',
  email_verified: true,
  name: '章魚燒',
});

// ---- 設定 ----

test('沒填 Client ID 或 Secret：Google 登入關閉', () => {
  withEnv({ GOOGLE_CLIENT_ID: 'id' }, () => assert.equal(readGoogleConfig(), null));
  withEnv({ GOOGLE_CLIENT_SECRET: 'secret' }, () => assert.equal(readGoogleConfig(), null));
});

test('回呼網址預設掛在 APP_URL 底下（結尾斜線會去掉），也可以另外指定', () => {
  withEnv(
    { GOOGLE_CLIENT_ID: ' id ', GOOGLE_CLIENT_SECRET: 'secret', APP_URL: 'https://app.test/' },
    () => {
      assert.deepEqual(readGoogleConfig(), {
        clientId: 'id',
        clientSecret: 'secret',
        redirectUri: 'https://app.test/api/v1/auth/google/callback',
      });
    },
  );
  withEnv(
    {
      GOOGLE_CLIENT_ID: 'id',
      GOOGLE_CLIENT_SECRET: 'secret',
      GOOGLE_REDIRECT_URI: 'https://api.test/cb',
    },
    () => assert.equal(readGoogleConfig().redirectUri, 'https://api.test/cb'),
  );
});

// ---- ① 轉去 Google ----

test('Google 登入頁網址帶齊參數，不會帶 Secret', () => {
  const url = new URL(googleAuthUrl(CONFIG, 'abc'));
  assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(url.searchParams.get('client_id'), 'fake-client-id');
  assert.equal(url.searchParams.get('redirect_uri'), CONFIG.redirectUri);
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('scope'), 'openid email profile');
  assert.equal(url.searchParams.get('state'), 'abc');
  assert.ok(!url.href.includes('fake-secret'));
});

// ---- state ----

test('state：每次都不一樣，cookie 是 httpOnly、Lax、只給 Google 登入 API、10 分鐘', () => {
  const res = fakeRes();
  const a = startState(res);
  const b = startState(res);
  assert.notEqual(a, b);
  assert.ok(a.length >= 43); // 32 bytes 的 base64url
  assert.deepEqual(res.set[0], {
    name: STATE_COOKIE,
    value: a,
    options: { httpOnly: true, sameSite: 'lax', path: '/api/v1/auth/google', maxAge: 600_000 },
  });
});

test('state：跟 cookie 一樣才通過，而且不管結果 cookie 都會清掉', () => {
  const cases = [
    { cookie: `sid=x; ${STATE_COOKIE}=good`, state: 'good', ok: true },
    { cookie: `${STATE_COOKIE}=good`, state: 'bad!', ok: false }, // 被竄改
    { cookie: `${STATE_COOKIE}=good`, state: 'goo', ok: false }, // 長度不同
    { cookie: 'sid=x', state: 'good', ok: false }, // 沒有 cookie（例如過期）
    { cookie: `${STATE_COOKIE}=good`, state: undefined, ok: false }, // 網址沒帶
    { cookie: `${STATE_COOKIE}=good`, state: ['good', 'good'], ok: false }, // ?state=a&state=b
  ];
  for (const { cookie, state, ok } of cases) {
    const res = fakeRes();
    const req = { headers: { cookie }, query: { state } };
    assert.equal(checkState(req, res), ok, JSON.stringify({ cookie, state }));
    assert.equal(res.cleared[0].name, STATE_COOKIE);
  }
});

// ---- ② ③ 換使用者資料 ----

test('用 code 換 token、再拿使用者資料；信箱轉小寫', async () => {
  const seen = await withFetch([TOKEN_OK, USER_OK], () => fetchGoogleProfile(CONFIG, 'the-code'));
  assert.equal(seen.error, undefined);
  assert.deepEqual(seen.result, {
    googleId: '1234567890',
    email: 'player@gmail.com',
    emailVerified: true,
    name: '章魚燒',
  });

  const [tokenCall, userCall] = seen.calls;
  assert.equal(tokenCall.url, 'https://oauth2.googleapis.com/token');
  assert.equal(tokenCall.init.method, 'POST');
  const body = new URLSearchParams(tokenCall.init.body);
  assert.equal(body.get('code'), 'the-code');
  assert.equal(body.get('client_secret'), 'fake-secret');
  assert.equal(body.get('redirect_uri'), CONFIG.redirectUri);
  assert.equal(body.get('grant_type'), 'authorization_code');
  assert.equal(userCall.url, 'https://openidconnect.googleapis.com/v1/userinfo');
  assert.equal(userCall.init.headers.Authorization, 'Bearer fake-access-token');
});

test('信箱沒驗證過：emailVerified 是 false（之後不能拿來合併帳號）', async () => {
  const user = json({ sub: '1', email: 'a@b.test', email_verified: 'true' }); // 字串不算
  const seen = await withFetch([TOKEN_OK, user], () => fetchGoogleProfile(CONFIG, 'c'));
  assert.equal(seen.result.emailVerified, false);
  assert.equal(seen.result.name, '');
});

test('Google 出錯：一律 502 google-failed，日誌不記 code、token、Secret', async () => {
  const cases = [
    [json({ error: 'invalid_grant' }, 400)], // code 過期或用過
    [() => Promise.reject(new TypeError('fetch failed'))], // 連不上
    [json({ id_token: 'x' })], // 沒給 access_token
    [TOKEN_OK, json({}, 401)], // 拿使用者資料失敗
    [TOKEN_OK, json({ sub: '1' })], // 沒給信箱
    [TOKEN_OK, json({ email: 'a@b.test' })], // 沒給編號
  ];
  for (const replies of cases) {
    const seen = await withFetch(replies, () => fetchGoogleProfile(CONFIG, 'secret-code'));
    assert.equal(seen.error?.status, 502);
    assert.equal(seen.error?.code, 'google-failed');
    const log = seen.errors.join('\n');
    assert.match(log, /\[Google 登入失敗\]/);
    for (const secret of ['secret-code', 'fake-access-token', 'fake-secret']) {
      assert.ok(!log.includes(secret), `日誌不能有 ${secret}`);
    }
  }
});

// ---- 新帳號暱稱 ----

test('暱稱：用 Google 名字，最多 20 字（emoji 不切一半）；沒有名字用信箱 @ 前面', () => {
  const p = (name, email = 'abcdef@gmail.com') => ({
    googleId: '1',
    email,
    emailVerified: true,
    name,
  });
  assert.equal(displayNameFrom(p('章魚燒')), '章魚燒');
  assert.equal(displayNameFrom(p('🐙'.repeat(25))), '🐙'.repeat(20));
  assert.equal(displayNameFrom(p('')), 'abcdef');
  assert.equal(displayNameFrom(p('', 'a'.repeat(30) + '@gmail.com')), 'a'.repeat(20));
});

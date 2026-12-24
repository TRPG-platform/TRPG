/* global console, fetch, process, Response, URL, URLSearchParams */
// Discord 登入（#214）：不連 Discord、不用資料庫，fetch 換成假的回應；找人、建 session 也用假的
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {
  DISCORD_STATE_COOKIE,
  checkDiscordState,
  discordAuthUrl,
  fetchDiscordProfile,
  readDiscordConfig,
  startDiscordState,
} from '../src/auth/discord.ts';
import { discordRouter } from '../src/auth/discordRouter.ts';

const CONFIG = {
  clientId: 'fake-client-id',
  clientSecret: 'fake-secret',
  redirectUri: 'http://localhost:5173/api/v1/auth/discord/callback',
};

// 換掉環境變數，測完還原（action 可以是 async）
async function withEnv(env, action) {
  const names = ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'DISCORD_REDIRECT_URI', 'APP_URL'];
  const old = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  for (const name of names) delete process.env[name];
  Object.assign(process.env, env);
  try {
    return await action();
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

// 換掉連到 Discord 的 fetch 和 console.error，依序回傳 replies；連本機（測 API 用）照常；測完還原
async function withFetch(replies, action) {
  const old = { fetch: globalThis.fetch, error: console.error };
  const seen = { calls: [], errors: [] };
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('http://127.0.0.1')) return old.fetch(url, init);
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
const TOKEN_OK = json({ access_token: 'fake-access-token', token_type: 'Bearer' });
const USER_OK = json({
  id: '80351110224678912',
  username: 'takoyaki_fan',
  global_name: '章魚燒',
  email: 'Player@Gmail.com',
  verified: true,
});

// ---- 設定 ----

test('沒填 Client ID 或 Secret：Discord 登入關閉', async () => {
  await withEnv({ DISCORD_CLIENT_ID: 'id' }, () => assert.equal(readDiscordConfig(), null));
  await withEnv({ DISCORD_CLIENT_SECRET: 'secret' }, () => assert.equal(readDiscordConfig(), null));
});

test('回呼網址預設掛在 APP_URL 底下（結尾斜線會去掉），也可以另外指定', async () => {
  await withEnv(
    { DISCORD_CLIENT_ID: ' id ', DISCORD_CLIENT_SECRET: 'secret', APP_URL: 'https://app.test/' },
    () => {
      assert.deepEqual(readDiscordConfig(), {
        clientId: 'id',
        clientSecret: 'secret',
        redirectUri: 'https://app.test/api/v1/auth/discord/callback',
      });
    },
  );
  await withEnv(
    {
      DISCORD_CLIENT_ID: 'id',
      DISCORD_CLIENT_SECRET: 'secret',
      DISCORD_REDIRECT_URI: 'https://api.test/cb',
    },
    () => assert.equal(readDiscordConfig().redirectUri, 'https://api.test/cb'),
  );
});

// ---- ① 轉去 Discord ----

test('Discord 授權頁網址帶齊參數（scope 只要 identify email），不會帶 Secret', () => {
  const url = new URL(discordAuthUrl(CONFIG, 'abc'));
  assert.equal(url.origin + url.pathname, 'https://discord.com/oauth2/authorize');
  assert.equal(url.searchParams.get('client_id'), 'fake-client-id');
  assert.equal(url.searchParams.get('redirect_uri'), CONFIG.redirectUri);
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('scope'), 'identify email');
  assert.equal(url.searchParams.get('state'), 'abc');
  assert.equal(url.searchParams.get('prompt'), 'consent');
  assert.ok(!url.href.includes('fake-secret'));
});

// ---- state ----

test('state：cookie 叫 discord_state、只給 Discord 登入 API、10 分鐘，跟 Google 的分開', () => {
  const res = fakeRes();
  const a = startDiscordState(res);
  assert.notEqual(a, startDiscordState(res));
  assert.deepEqual(res.set[0], {
    name: 'discord_state',
    value: a,
    options: { httpOnly: true, sameSite: 'lax', path: '/api/v1/auth/discord', maxAge: 600_000 },
  });
  assert.equal(DISCORD_STATE_COOKIE, 'discord_state');
});

test('state：跟 cookie 一樣才通過；拿 Google 的 state 來也不行；cookie 都會清掉', () => {
  const cases = [
    { cookie: `sid=x; ${DISCORD_STATE_COOKIE}=good`, state: 'good', ok: true },
    { cookie: `${DISCORD_STATE_COOKIE}=good`, state: 'bad!', ok: false }, // 被竄改
    { cookie: 'google_state=good', state: 'good', ok: false }, // 別家的 cookie
    { cookie: `${DISCORD_STATE_COOKIE}=good`, state: undefined, ok: false }, // 網址沒帶
  ];
  for (const { cookie, state, ok } of cases) {
    const res = fakeRes();
    const req = { headers: { cookie }, query: { state } };
    assert.equal(checkDiscordState(req, res), ok, JSON.stringify({ cookie, state }));
    assert.equal(res.cleared[0].name, DISCORD_STATE_COOKIE);
  }
});

// ---- ② ③ 換使用者資料 ----

test('用 code 換 token（表單格式）、再拿使用者資料；信箱轉小寫，名字用 global_name', async () => {
  const seen = await withFetch([TOKEN_OK, USER_OK], () => fetchDiscordProfile(CONFIG, 'the-code'));
  assert.equal(seen.error, undefined);
  assert.deepEqual(seen.result, {
    discordId: '80351110224678912',
    email: 'player@gmail.com',
    emailVerified: true,
    name: '章魚燒',
  });

  const [tokenCall, userCall] = seen.calls;
  assert.equal(tokenCall.url, 'https://discord.com/api/oauth2/token');
  assert.equal(tokenCall.init.method, 'POST');
  assert.equal(tokenCall.init.headers['Content-Type'], 'application/x-www-form-urlencoded');
  const body = new URLSearchParams(tokenCall.init.body);
  assert.equal(body.get('code'), 'the-code');
  assert.equal(body.get('client_id'), 'fake-client-id');
  assert.equal(body.get('client_secret'), 'fake-secret');
  assert.equal(body.get('redirect_uri'), CONFIG.redirectUri);
  assert.equal(body.get('grant_type'), 'authorization_code');
  assert.equal(userCall.url, 'https://discord.com/api/users/@me');
  assert.equal(userCall.init.headers.Authorization, 'Bearer fake-access-token');
});

test('沒有 global_name 用 username；沒信箱或沒驗證：emailVerified 是 false', async () => {
  const cases = [
    [
      { id: '1', username: 'u', global_name: null, email: 'a@b.test', verified: true },
      'a@b.test',
      true,
    ],
    [{ id: '1', username: 'u', email: null, verified: true }, null, false], // 只用手機註冊
    [{ id: '1', username: 'u' }, null, false], // 沒給 email 欄位
    [{ id: '1', username: 'u', email: 'a@b.test', verified: false }, 'a@b.test', false],
    [{ id: '1', username: 'u', email: 'a@b.test', verified: 'true' }, 'a@b.test', false], // 字串不算
  ];
  for (const [user, email, verified] of cases) {
    const seen = await withFetch([TOKEN_OK, json(user)], () => fetchDiscordProfile(CONFIG, 'c'));
    assert.equal(seen.result.name, 'u');
    assert.equal(seen.result.email, email);
    assert.equal(seen.result.emailVerified, verified, JSON.stringify(user));
  }
});

test('Discord 出錯：一律 502 discord-failed，日誌不記 code、token、Secret', async () => {
  const cases = [
    [json({ error: 'invalid_grant' }, 400)], // code 過期或用過
    [() => Promise.reject(new TypeError('fetch failed'))], // 連不上
    [json({ token_type: 'Bearer' })], // 沒給 access_token
    [TOKEN_OK, json({}, 401)], // 拿使用者資料失敗
    [TOKEN_OK, json({ username: 'u', email: 'a@b.test' })], // 沒給編號
  ];
  for (const replies of cases) {
    const seen = await withFetch(replies, () => fetchDiscordProfile(CONFIG, 'secret-code'));
    assert.equal(seen.error?.status, 502);
    assert.equal(seen.error?.code, 'discord-failed');
    const log = seen.errors.join('\n');
    assert.match(log, /\[Discord 登入失敗\]/);
    for (const secret of ['secret-code', 'fake-access-token', 'fake-secret']) {
      assert.ok(!log.includes(secret), `日誌不能有 ${secret}`);
    }
  }
});

// ---- 兩支 API（找人、建 session 用假的） ----

// 開一個只有 Discord 路由的小伺服器；found 是假的找人結果
async function withServer(found, action) {
  const calls = { profiles: [], sessions: [] };
  const app = express();
  app.use(
    '/api/v1/auth',
    discordRouter({
      findUser: async (profile) => {
        calls.profiles.push(profile);
        return found;
      },
      startSession: async (userId) => {
        calls.sessions.push(userId);
        return 'fake-sid';
      },
    }),
  );
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/v1/auth`;
  const get = (path, cookie) =>
    fetch(base + path, { redirect: 'manual', headers: cookie ? { cookie } : {} });
  try {
    await action(get, calls);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

const ENV = {
  DISCORD_CLIENT_ID: 'id',
  DISCORD_CLIENT_SECRET: 'secret',
  APP_URL: 'http://app.test',
};
const okCallback = (get) => get('/discord/callback?code=c&state=s1', 'discord_state=s1');

test('API：沒填設定 → 轉回登入頁 ?discord=unavailable', async () => {
  await withEnv({ APP_URL: 'http://app.test' }, () =>
    withServer({ userId: 'u1' }, async (get) => {
      const res = await get('/discord');
      assert.equal(res.status, 302);
      assert.equal(res.headers.get('location'), 'http://app.test/login?discord=unavailable');
    }),
  );
});

test('API：有設定 → 設 state cookie 並轉去 Discord', async () => {
  await withEnv(ENV, () =>
    withServer({ userId: 'u1' }, async (get) => {
      const res = await get('/discord');
      const to = new URL(res.headers.get('location'));
      assert.equal(to.origin, 'https://discord.com');
      const cookie = res.headers.get('set-cookie');
      assert.match(cookie, new RegExp(`^discord_state=${to.searchParams.get('state')};`));
    }),
  );
});

test('API：成功 → 把 Discord 資料交給找人函式、設登入 cookie、回首頁', async () => {
  await withEnv(ENV, async () => {
    const seen = await withFetch([TOKEN_OK, USER_OK], () =>
      withServer({ userId: 'u1' }, async (get, calls) => {
        const res = await okCallback(get);
        assert.equal(res.headers.get('location'), 'http://app.test/');
        assert.match(res.headers.getSetCookie().join('\n'), /sid=fake-sid/);
        assert.deepEqual(calls.profiles, [
          {
            providerUserId: '80351110224678912',
            email: 'player@gmail.com',
            emailVerified: true,
            name: '章魚燒',
          },
        ]);
        assert.deepEqual(calls.sessions, ['u1']);
      }),
    );
    assert.equal(seen.error, undefined);
  });
});

test('API：沒驗證信箱、已刪除、已停權 → 轉回登入頁對應的錯誤，不建 session', async () => {
  for (const error of ['unverified', 'deleted', 'suspended']) {
    await withEnv(ENV, () =>
      withFetch([TOKEN_OK, USER_OK], () =>
        withServer({ error }, async (get, calls) => {
          const res = await okCallback(get);
          assert.equal(res.headers.get('location'), `http://app.test/login?discord=${error}`);
          assert.deepEqual(calls.sessions, []);
        }),
      ),
    );
  }
});

test('API：state 被竄改、按取消、Discord 出錯 → 不找人、不建 session', async () => {
  const cases = [
    ['/discord/callback?code=c&state=evil', 'discord_state=s1', [], 'failed'],
    ['/discord/callback?code=c&state=s1', undefined, [], 'failed'], // 沒有 cookie
    ['/discord/callback?error=access_denied&state=s1', 'discord_state=s1', [], 'cancelled'],
    ['/discord/callback?code=c&state=s1', 'discord_state=s1', [json({}, 500)], 'failed'],
  ];
  for (const [path, cookie, replies, error] of cases) {
    await withEnv(ENV, () =>
      withFetch(replies, () =>
        withServer({ userId: 'u1' }, async (get, calls) => {
          const res = await get(path, cookie);
          assert.equal(res.headers.get('location'), `http://app.test/login?discord=${error}`, path);
          assert.deepEqual(calls.profiles, []);
          assert.deepEqual(calls.sessions, []);
        }),
      ),
    );
  }
});

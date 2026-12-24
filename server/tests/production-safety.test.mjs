// 正式站的安全設定：cookie 只走 https、測試帳號進不了正式資料庫。不用資料庫
/* global process */
import test from 'node:test';
import assert from 'node:assert/strict';
import { clearSidCookie, setSidCookie } from '../dist/auth/rules.js';
import { oauthState } from '../dist/auth/oauth.js';
import { seedBlockedReason } from '../dist/seedGuard.js';

/** 用指定的 NODE_ENV 呼叫每個會設 cookie 的函式，回傳它們的 secure。 */
function secureFlags(nodeEnv) {
  const saved = process.env.NODE_ENV;
  if (nodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = nodeEnv;
  const options = [];
  const res = {
    cookie: (_name, _value, option) => options.push(option),
    clearCookie: (_name, option) => options.push(option),
  };
  try {
    setSidCookie(res, 'token');
    clearSidCookie(res);
    const state = oauthState('test_state', '/api/v1/auth/test');
    state.start(res);
    state.check({ headers: {}, query: {} }, res);
  } finally {
    if (saved === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = saved;
  }
  for (const option of options) {
    assert.equal(option.httpOnly, true);
    assert.equal(option.sameSite, 'lax');
  }
  return options.map((option) => option.secure);
}

test('登入和第三方登入的 cookie：正式環境只走 https，本機開發不加', () => {
  assert.deepEqual(secureFlags('production'), [true, true, true, true]);
  const none = [undefined, undefined, undefined, undefined];
  assert.deepEqual(secureFlags(undefined), none);
  assert.deepEqual(secureFlags('development'), none);
});

test('測試帳號只能寫進自己電腦的資料庫', () => {
  const url = (host) => `postgresql://user:pw@${host}:5432/takoyaki?schema=public`;
  for (const host of ['localhost', '127.0.0.1', '[::1]']) {
    assert.equal(seedBlockedReason(url(host), undefined), null);
    assert.equal(seedBlockedReason(url(host), 'development'), null);
    assert.match(seedBlockedReason(url(host), 'production'), /正式環境/);
  }
  // Render 的內部和外部連線網址、看起來像 localhost 的網址
  for (const host of [
    'dpg-abc-a',
    'dpg-abc-a.singapore-postgres.render.com',
    'localhost.example.com',
  ]) {
    assert.match(seedBlockedReason(url(host), undefined), /自己電腦/);
  }
  assert.match(seedBlockedReason(undefined, undefined), /DATABASE_URL/);
  assert.match(seedBlockedReason('not a url', undefined), /DATABASE_URL/);
});

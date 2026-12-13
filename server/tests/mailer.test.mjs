/* global console, process, Response */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  passwordResetMail,
  requireMailDelivery,
  sendMail,
  verificationMail,
} from '../src/auth/mailer.ts';

const KEY = 're_fake_key_for_test';
const LOG_LINE = '[驗證碼] player@example.test：123456（10 分鐘內有效）';
const mail = verificationMail('123456', 10);

// 換掉環境變數、fetch、console，測完還原；不會真的連網路
async function run({ env = {}, reply }, action) {
  const names = ['NODE_ENV', 'RESEND_API_KEY', 'MAIL_FROM', 'APP_URL'];
  const oldEnv = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  const old = { fetch: globalThis.fetch, log: console.log, error: console.error };
  const seen = { calls: [], logs: [], errors: [], error: null };
  for (const name of names) delete process.env[name];
  Object.assign(process.env, env);
  globalThis.fetch = async (url, init) => {
    seen.calls.push({ url, init });
    if (!reply) throw new Error('這個測試不應該連網路');
    return reply();
  };
  console.log = (line) => seen.logs.push(line);
  console.error = (line) => seen.errors.push(line);
  try {
    await action();
  } catch (err) {
    seen.error = err;
  } finally {
    globalThis.fetch = old.fetch;
    console.log = old.log;
    console.error = old.error;
    for (const name of names) {
      if (oldEnv[name] === undefined) delete process.env[name];
      else process.env[name] = oldEnv[name];
    }
  }
  return seen;
}
const send = () => sendMail('player@example.test', mail, LOG_LINE);
const ok = () => Response.json({ id: 'mail-1' });

test('沒填金鑰：開發模式照舊把原本的文字印在終端機', async () => {
  for (const key of [undefined, '', '  ']) {
    const env = { NODE_ENV: 'development', ...(key !== undefined && { RESEND_API_KEY: key }) };
    const seen = await run({ env }, send);
    assert.equal(seen.error, null);
    assert.deepEqual(seen.logs, [LOG_LINE]);
    assert.equal(seen.calls.length, 0);
  }
});

test('NODE_ENV=test：有填金鑰也不寄信，只印在終端機', async () => {
  const seen = await run({ env: { NODE_ENV: 'test', RESEND_API_KEY: KEY } }, send);
  assert.equal(seen.error, null);
  assert.deepEqual(seen.logs, [LOG_LINE]);
  assert.equal(seen.calls.length, 0);
});

test('沒填金鑰：正式模式或沒設定模式回 503 delivery-unavailable，不印驗證碼', async () => {
  for (const env of [{ NODE_ENV: 'production' }, {}]) {
    for (const action of [send, requireMailDelivery]) {
      const seen = await run({ env }, action);
      assert.equal(seen.error?.status, 503);
      assert.equal(seen.error?.code, 'delivery-unavailable');
      assert.deepEqual(seen.logs, []);
    }
  }
});

test('有填金鑰：呼叫 Resend，欄位和標頭正確，驗證碼不印在終端機', async () => {
  const env = {
    NODE_ENV: 'production',
    RESEND_API_KEY: KEY,
    MAIL_FROM: 'T <noreply@example.test>',
  };
  const seen = await run({ env, reply: ok }, async () => {
    requireMailDelivery();
    await send();
  });
  assert.equal(seen.error, null);
  assert.equal(seen.calls.length, 1);
  const { url, init } = seen.calls[0];
  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.Authorization, `Bearer ${KEY}`);
  assert.ok(init.headers['User-Agent']);
  assert.deepEqual(JSON.parse(init.body), {
    from: 'T <noreply@example.test>',
    to: 'player@example.test',
    ...mail,
  });
  assert.deepEqual(seen.logs, []);
});

test('MAIL_FROM 沒填或留空：用 Resend 的測試寄件人', async () => {
  const env = { NODE_ENV: 'development', RESEND_API_KEY: KEY, MAIL_FROM: '' };
  const seen = await run({ env, reply: ok }, send);
  assert.equal(JSON.parse(seen.calls[0].init.body).from, 'Takoyaki <onboarding@resend.dev>');
});

test('寄失敗：回 503 delivery-failed，日誌沒有金鑰、收件人、驗證碼', async () => {
  const replies = [
    () => Response.json({ name: 'validation_error', message: `bad ${KEY}` }, { status: 401 }),
    () => new Response('<html>壞掉</html>', { status: 500 }),
    () => {
      throw new TypeError(`"Bearer ${KEY}" is an invalid header value`);
    },
  ];
  for (const reply of replies) {
    const seen = await run({ env: { NODE_ENV: 'development', RESEND_API_KEY: KEY }, reply }, send);
    assert.equal(seen.error?.status, 503);
    assert.equal(seen.error?.code, 'delivery-failed');
    assert.equal(seen.errors.length, 1);
    assert.doesNotMatch([...seen.logs, ...seen.errors].join('\n'), /re_fake|player@|123456/);
  }
});

test('信件內容：驗證碼和重設連結，純文字與 HTML 都有', async () => {
  assert.match(mail.text, /123456/);
  assert.match(mail.html, /123456/);
  const cases = [
    [{}, 'http://localhost:5173/forgot-password?token=abc-_1'],
    [{ APP_URL: 'https://example.test/' }, 'https://example.test/forgot-password?token=abc-_1'],
  ];
  for (const [env, link] of cases) {
    await run({ env }, () => {
      const reset = passwordResetMail('abc-_1');
      assert.ok(reset.text.includes(link));
      assert.ok(reset.html.includes(`href="${link}"`));
    }).then((seen) => assert.equal(seen.error, null));
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { login, hasSession, registerAccount, requestVerificationCode } from '../src/data/auth';

test('本機註冊會送正確欄位並顯示後端驗證錯誤', async () => {
  const original = globalThis.fetch;
  const calls: { path: string; body: unknown }[] = [];
  globalThis.fetch = async (input, init) => {
    calls.push({ path: String(input), body: JSON.parse(String(init?.body)) });
    if (String(input).endsWith('/register')) return Response.json({ error: { message: '輸入有誤', fields: { verificationCode: '驗證碼不正確' } } }, { status: 400 });
    return new Response(null, { status: 204 });
  };
  try {
    await requestVerificationCode('test@example.test');
    assert.deepEqual(calls[0], { path: '/api/v1/auth/verification-codes', body: { email: 'test@example.test' } });
    await assert.rejects(registerAccount({ email: 'test@example.test', displayName: '測試', password: 'test1234', passwordConfirm: 'test1234', verificationCode: '000000' }), /驗證碼不正確/);
    assert.equal(calls[1].path, '/api/v1/auth/register');
  } finally { globalThis.fetch = original; }
});

test('登入與初始登入狀態查詢都能在逾時後結束，重試可成功', async (t) => {
  const original = globalThis.fetch;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    globalThis.fetch = async (_, init) => new Promise<Response>((_, reject) => {
      assert.ok(init?.signal);
      init.signal.addEventListener('abort', () => reject(new Error('aborted')));
    });
    for (const run of [() => login('member@example.test', 'test1234'), hasSession]) {
      const result = assert.rejects(run(), /逾時/);
      t.mock.timers.tick(20000);
      await result;
    }
    globalThis.fetch = async () => Response.json({ id: 'member' });
    await login('member@example.test', 'test1234');
    assert.equal(await hasSession(), true);
    globalThis.fetch = async () => Response.json({ error: { message: '帳號或密碼錯誤' } }, { status: 401 });
    await assert.rejects(login('member@example.test', 'bad1234'), /帳號或密碼錯誤/);
    assert.equal(await hasSession(), false);
  } finally { globalThis.fetch = original; }
});

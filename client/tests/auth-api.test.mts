import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerAccount, requestVerificationCode } from '../src/data/auth';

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

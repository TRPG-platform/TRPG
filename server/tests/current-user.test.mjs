/* global process */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { getCurrentUserId, resolveCurrentUser } from '../dist/currentUser.js';

const makeRequest = (cookie, header) => ({
  headers: { cookie },
  get(name) { return name.toLowerCase() === 'x-dev-user-id' ? header : undefined; },
});
const call = (middleware, request) => new Promise((resolve, reject) =>
  middleware(request, {}, (error) => error ? reject(error) : resolve()));

test('有效的登入 cookie 使用資料庫確認身分', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  let query;
  const db = { session: { findFirst: async (input) => { query = input; return { userId: id }; } } };
  const req = makeRequest('sid=test-token');
  await call(resolveCurrentUser(db), req);
  assert.equal(getCurrentUserId(req), id);
  assert.equal(query.where.tokenHash, createHash('sha256').update('test-token').digest('hex'));
  assert.deepEqual(query.where.user, { deletedAt: null, suspendedAt: null });
});

test('正式環境不接受測試標頭或無效的登入狀態', async () => {
  const previous = process.env.NODE_ENV;
  const previousFlag = process.env.ROOM_DEV_AUTH;
  process.env.NODE_ENV = 'production';
  process.env.ROOM_DEV_AUTH = 'true';
  try {
    const req = makeRequest('sid=expired', '11111111-1111-4111-8111-111111111111');
    await call(resolveCurrentUser({ session: { findFirst: async () => null } }), req);
    assert.equal(getCurrentUserId(req), null);
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previous;
    if (previousFlag === undefined) delete process.env.ROOM_DEV_AUTH; else process.env.ROOM_DEV_AUTH = previousFlag;
  }
});

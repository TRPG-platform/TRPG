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
  assert.deepEqual(query.where.user, { deletedAt: null });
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

test('組員站只接受五個信箱，舊帳號連線、匿名素材及註冊都不能使用', async () => {
  const { identifyUser, teamAccess, teamEmails } = await import('../dist/currentUser.js');
  const prev = process.env.TEAM_TEST_ONLY;
  try {
    process.env.TEAM_TEST_ONLY = 'true';
    assert.deepEqual(teamEmails, ['testgm', 'testpl1', 'testpl2', 'testpl3', 'testpl4'].map(n => n + '@team.example.test'));
    const db = { session: { findFirst: async () => ({ userId: 'player', user: { email: 'other@example.test' } }) } };
    assert.equal(await identifyUser(db, { cookie: 'sid=old' }), null);
    for (const path of ['/api/uploads/portraits/test.png', '/api/v1/rooms/recruiting', '/api/v1/auth/me']) {
      await assert.rejects(call(teamAccess, { path, method: 'GET' }), { status: 401 });
    }
    await call(teamAccess, { path: '/api/v1/auth/login', method: 'POST' });
    for (const name of ['google', 'discord']) {
      let target;
      teamAccess({ path: `/api/v1/auth/${name}`, method: 'GET' }, { redirect: (to) => { target = to; } }, () => assert.fail('不應放行'));
      assert.equal(target, `/login?${name}=unavailable`);
      await assert.rejects(call(teamAccess, { path: `/api/v1/auth/${name}/callback`, method: 'GET' }), { status: 401 });
    }
    for (const email of teamEmails) {
      db.session.findFirst = async () => ({ userId: 'player', user: { email } });
      const req = { ...makeRequest('sid=active'), path: '/api/v1/rooms/recruiting', method: 'GET' };
      await call(resolveCurrentUser(db), req);
      await call(teamAccess, req);
      req.method = 'POST';
      req.path = '/api/v1/auth/register';
      await assert.rejects(call(teamAccess, req), { status: 403 });
    }
  } finally {
    if (prev === undefined) delete process.env.TEAM_TEST_ONLY;
    else process.env.TEAM_TEST_ONLY = prev;
  }
});

/* global process */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { getCurrentUserId, identifyUsers, resolveCurrentUser } from '../dist/currentUser.js';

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

test('即時推送一次查多人時，停權和刪除的帳號一樣當成沒登入（#256、#259）', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  let query;
  const valid = createHash('sha256').update('ok-token').digest('hex');
  const db = { session: { findMany: async (input) => { query = input; return [{ tokenHash: valid, userId: id }]; } } };
  const users = await identifyUsers(db, [{ cookie: 'sid=ok-token' }, { cookie: 'sid=suspended-token' }, {}]);
  assert.deepEqual(users, [id, null, null], '查不到的（停權、過期、沒登入）都是 null');
  assert.deepEqual(query.where.user, { deletedAt: null, suspendedAt: null });
  assert.equal(query.where.tokenHash.in.length, 2, '兩條有 cookie 的連線一次查完');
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

// 登入期限：每次請求自動延長成「現在起 7 天」；距離上次延長不到 1 小時就不寫資料庫
const DAY = 24 * 60 * 60 * 1000;
const sessionDb = (expiresAt, updateMany) => ({ session: {
  findFirst: async () => ({ id: 'session-1', userId: '11111111-1111-4111-8111-111111111111', expiresAt }),
  updateMany,
} });
const makeResponse = () => {
  const cookies = [];
  return { cookies, cookie(name, value, options) { cookies.push({ name, value, options }); } };
};
const callWith = (middleware, request, response) => new Promise((resolve, reject) =>
  middleware(request, response, (error) => error ? reject(error) : resolve()));

test('上次延長超過 1 小時：延長資料庫期限並重新設定 cookie', async () => {
  let update;
  const db = sessionDb(new Date(Date.now() + 3 * DAY), async (input) => { update = input; return { count: 1 }; });
  const res = makeResponse();
  const before = Date.now();
  await callWith(resolveCurrentUser(db), makeRequest('sid=test-token'), res);
  assert.equal(update.where.id, 'session-1');
  assert.ok(update.where.expiresAt.gt instanceof Date, '已失效的 session 不能被延長');
  const extended = update.data.expiresAt.getTime();
  assert.ok(extended >= before + 7 * DAY && extended <= Date.now() + 7 * DAY);
  assert.equal(res.cookies.length, 1);
  assert.equal(res.cookies[0].name, 'sid');
  assert.equal(res.cookies[0].value, 'test-token');
  assert.equal(res.cookies[0].options.maxAge, 7 * DAY);
  assert.equal(res.cookies[0].options.httpOnly, true);
});

test('1 小時內剛延長過：不寫資料庫、不重設 cookie', async () => {
  let isUpdated = false;
  const db = sessionDb(new Date(Date.now() + 7 * DAY - 10 * 60 * 1000), async () => { isUpdated = true; return { count: 1 }; });
  const res = makeResponse();
  const req = makeRequest('sid=test-token');
  await callWith(resolveCurrentUser(db), req, res);
  assert.equal(isUpdated, false);
  assert.equal(res.cookies.length, 0);
  assert.equal(getCurrentUserId(req), '11111111-1111-4111-8111-111111111111');
});

test('延長時 session 已被登出（沒有更新到）：不重設 cookie', async () => {
  const db = sessionDb(new Date(Date.now() + DAY), async () => ({ count: 0 }));
  const res = makeResponse();
  await callWith(resolveCurrentUser(db), makeRequest('sid=test-token'), res);
  assert.equal(res.cookies.length, 0);
});

test('延長失敗不影響這次請求', async () => {
  const db = sessionDb(new Date(Date.now() + DAY), async () => { throw new Error('db down'); });
  const req = makeRequest('sid=test-token');
  await callWith(resolveCurrentUser(db), req, makeResponse());
  assert.equal(getCurrentUserId(req), '11111111-1111-4111-8111-111111111111');
});

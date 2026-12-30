/* global process, fetch */
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { roomRouter } from '../dist/room-api.js';
import { errorHandler } from '../dist/errors.js';

test('本機測試身分與輸入驗證不會在不合法請求中碰觸資料庫', async () => {
  process.env.ROOM_DEV_AUTH = 'true';
  let connections = 0;
  const pool = { connect() { connections++; throw new Error('意外連線'); } };
  const app = express(); app.use(express.json()); app.use('/api/v1/rooms', roomRouter(pool)); app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/v1/rooms`;
  try {
    const send = (path, options = {}) => fetch(base + path, options);
    let response = await send('/A7F3K9/ready', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ isReady: true }) });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: { code: 'unauthorized', message: '請先登入' } });
    response = await send('/short/ready', { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-dev-user-id': '11111111-1111-4111-8111-111111111111' }, body: JSON.stringify({ isReady: true }) });
    assert.equal(response.status, 400);
    response = await send('/A7F3K9/ready', { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-dev-user-id': '11111111-1111-4111-8111-111111111111' }, body: JSON.stringify({ isReady: 'yes' }) });
    assert.equal(response.status, 400);
    response = await send('/', { method: 'POST', headers: { 'content-type': 'application/json', 'x-dev-user-id': '22222222-2222-4222-8222-222222222222' }, body: JSON.stringify({ scriptId: 'script', ruleSystem: 'CoC 7e', maxPlayers: 11 }) });
    assert.equal(response.status, 400);
    assert.equal(connections, 0);
    process.env.NODE_ENV = 'production';
    response = await send('/A7F3K9/state', { headers: { 'x-dev-user-id': '22222222-2222-4222-8222-222222222222' } });
    assert.equal(response.status, 401);
  } finally {
    delete process.env.NODE_ENV;
    delete process.env.ROOM_DEV_AUTH;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('公開房間查詢使用 Prisma 參數化查詢', async () => {
  let captured;
  const db = { $queryRaw(query) { captured = query; return Promise.resolve([]); } };
  const app = express();
  app.use('/api/v1/rooms', roomRouter(db));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/rooms/recruiting`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), []);
    assert.ok(captured);
    assert.ok(Array.isArray(captured.values));
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('首頁我的房間：未登入 401，登入後只用目前使用者查等待中、跑團中的房間並依排序', async () => {
  process.env.ROOM_DEV_AUTH = 'true';
  const captured = [];
  const db = { $queryRaw(query) { captured.push(query); return Promise.resolve([{ roomCode: 'A7F3K9', title: '洋詭異人館', role: 'gm', playStyle: '', scriptCoverUrl: null }]); } };
  const app = express();
  app.use('/api/v1/rooms', roomRouter(db));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/v1/rooms/mine`;
  const actor = '33333333-3333-4333-8333-333333333333';
  try {
    let response = await fetch(base);
    assert.equal(response.status, 401);
    assert.equal(captured.length, 0);

    response = await fetch(`${base}?sort=created`, { headers: { 'x-dev-user-id': actor } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), [{ roomCode: 'A7F3K9', title: '洋詭異人館', role: 'gm', playStyle: '—', coverUrl: null }]);
    assert.deepEqual(captured[0].values, [actor, actor, actor]);
    const sql = captured[0].strings.join('?');
    assert.match(sql, /r\.status IN \('waiting', 'playing'\)/);
    assert.doesNotMatch(sql, /is_public/);
    assert.match(sql, /ORDER BY r\.created_at DESC/);

    await fetch(base, { headers: { 'x-dev-user-id': actor } });
    assert.match(captured[1].strings.join('?'), /ORDER BY r\.scheduled_at NULLS LAST/);
  } finally {
    delete process.env.ROOM_DEV_AUTH;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('離開房間：玩家在等待中、跑團中都能離開；GM、非成員、已結束的房間不行', async () => {
  process.env.ROOM_DEV_AUTH = 'true';
  const gm = '44444444-4444-4444-8444-444444444444';
  const player = '55555555-5555-4555-8555-555555555555';
  const stranger = '66666666-6666-4666-8666-666666666666';
  let status = 'playing';
  let members = [];
  let bumps = 0;
  const db = {
    $transaction: (run) => run(db),
    $queryRaw: async () => [{ id: '77777777-7777-4777-8777-777777777777', room_code: 'A7F3K9', gm_id: gm, status, settings: {} }],
    roomMember: {
      findUnique: async ({ where }) => members.includes(where.roomId_userId.userId) ? { userId: where.roomId_userId.userId } : null,
      delete: async ({ where }) => { members = members.filter((id) => id !== where.roomId_userId.userId); },
    },
    room: { update: async () => { bumps++; } },
  };
  const app = express();
  app.use('/api/v1/rooms', roomRouter(db));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const leave = async (actor) => (await fetch(`http://127.0.0.1:${server.address().port}/api/v1/rooms/A7F3K9/leave`, { method: 'POST', headers: { 'x-dev-user-id': actor } })).status;
  try {
    for (status of ['waiting', 'playing']) {
      members = [gm, player]; bumps = 0;
      assert.equal(await leave(gm), 403);
      assert.equal(await leave(stranger), 403);
      assert.equal(bumps, 0);
      assert.equal(await leave(player), 200);
      assert.deepEqual(members, [gm]);
      assert.equal(bumps, 1);
    }
    status = 'ended'; members = [gm, player];
    assert.equal(await leave(player), 409);
    assert.deepEqual(members, [gm, player]);
  } finally {
    delete process.env.ROOM_DEV_AUTH;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('踢除玩家：只有 GM 能踢等待中房間的玩家，不能踢自己', async () => {
  process.env.ROOM_DEV_AUTH = 'true';
  const gm = '44444444-4444-4444-8444-444444444444';
  const player = '55555555-5555-4555-8555-555555555555';
  const other = '66666666-6666-4666-8666-666666666666';
  let status = 'waiting';
  let members = [gm, player, other];
  let bumps = 0;
  const db = {
    $transaction: (run) => run(db),
    $queryRaw: async () => [{ id: '77777777-7777-4777-8777-777777777777', room_code: 'A7F3K9', gm_id: gm, status, settings: {} }],
    roomMember: { deleteMany: async ({ where }) => {
      const before = members.length;
      members = members.filter((id) => id !== where.userId);
      return { count: before - members.length };
    } },
    room: { update: async () => { bumps++; } },
  };
  const app = express();
  app.use('/api/v1/rooms', roomRouter(db));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const kick = async (actor, target) => (await fetch(`http://127.0.0.1:${server.address().port}/api/v1/rooms/A7F3K9/members/${target}`, { method: 'DELETE', headers: actor ? { 'x-dev-user-id': actor } : {} })).status;
  try {
    assert.equal(await kick(null, player), 401);
    assert.equal(await kick(other, player), 403);
    assert.equal(await kick(gm, gm), 400);
    assert.equal(await kick(gm, 'not-a-uuid'), 404);
    status = 'playing';
    assert.equal(await kick(gm, player), 409);
    status = 'waiting';
    assert.deepEqual(members, [gm, player, other]);
    assert.equal(bumps, 0);
    assert.equal(await kick(gm, player), 200);
    assert.deepEqual(members, [gm, other]);
    assert.equal(bumps, 1);
    assert.equal(await kick(gm, player), 404);
    assert.equal(bumps, 1);
  } finally {
    delete process.env.ROOM_DEV_AUTH;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('打開禁止既有角色：只取消加入房間前建立的角色和準備，關閉或改其他設定不影響', async () => {
  process.env.ROOM_DEV_AUTH = 'true';
  const gm = '44444444-4444-4444-8444-444444444444';
  const [oldPlayer, newPlayer, emptyPlayer] = ['5', '6', '8'].map((n) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`);
  const joinedAt = new Date('2026-12-24T10:00:00Z');
  const characters = [
    { id: 'old', createdAt: new Date('2026-12-24T09:59:59Z') },
    { id: 'new', createdAt: new Date('2026-12-24T10:00:01Z') },
  ];
  let members, updates, status = 'waiting';
  const reset = () => {
    updates = 0;
    members = [
      { userId: gm, characterId: null, isReady: false, joinedAt },
      { userId: oldPlayer, characterId: 'old', isReady: true, joinedAt },
      { userId: newPlayer, characterId: 'new', isReady: true, joinedAt },
      { userId: emptyPlayer, characterId: null, isReady: false, joinedAt },
    ];
  };
  const db = {
    $transaction: (run) => run(db),
    $queryRaw: async () => [{ id: '77777777-7777-4777-8777-777777777777', room_code: 'A7F3K9', gm_id: gm, status, settings: {} }],
    roomMember: {
      findMany: async () => members.filter((item) => item.characterId !== null),
      updateMany: async ({ where, data }) => {
        for (const item of members) if (where.userId.in.includes(item.userId)) Object.assign(item, data);
      },
    },
    character: { findMany: async ({ where }) => characters.filter((item) => where.id.in.includes(item.id)) },
    room: { update: async () => { updates++; } },
  };
  const app = express();
  app.use(express.json());
  app.use('/api/v1/rooms', roomRouter(db));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const change = async (actor, settings) => (await fetch(`http://127.0.0.1:${server.address().port}/api/v1/rooms/A7F3K9/settings`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', 'x-dev-user-id': actor }, body: JSON.stringify({ settings }),
  })).status;
  const chosen = () => members.map((item) => [item.characterId, item.isReady]);
  const untouched = [[null, false], ['old', true], ['new', true], [null, false]];
  try {
    reset();
    assert.equal(await change(oldPlayer, { disallowExistingCharacters: true }), 403);
    assert.equal(await change(gm, { enableEffects: true }), 200);
    assert.equal(await change(oldPlayer, { isSceneFullscreen: true }), 403);
    assert.equal(await change(gm, { isSceneFullscreen: true }), 200);
    assert.equal(await change(gm, { isSceneFullscreen: 'yes' }), 400);
    assert.equal(await change(gm, { disallowExistingCharacters: false }), 200);
    assert.deepEqual(chosen(), untouched);

    reset();
    assert.equal(await change(gm, { disallowExistingCharacters: true }), 200);
    assert.deepEqual(chosen(), [[null, false], [null, false], ['new', true], [null, false]]);
    assert.equal(updates, 1);

    // 開始後不能變更，角色也不會被取消
    reset(); status = 'playing';
    assert.equal(await change(gm, { disallowExistingCharacters: true }), 409);
    assert.deepEqual(chosen(), untouched);
  } finally {
    delete process.env.ROOM_DEV_AUTH;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

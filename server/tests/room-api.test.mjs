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

test('首頁我的房間：未登入 401，登入後只用目前使用者查跑團中的房間並依排序', async () => {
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
    assert.match(sql, /r\.status='playing'/);
    assert.doesNotMatch(sql, /is_public/);
    assert.match(sql, /ORDER BY r\.created_at DESC/);

    await fetch(base, { headers: { 'x-dev-user-id': actor } });
    assert.match(captured[1].strings.join('?'), /ORDER BY r\.scheduled_at NULLS LAST/);
  } finally {
    delete process.env.ROOM_DEV_AUTH;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

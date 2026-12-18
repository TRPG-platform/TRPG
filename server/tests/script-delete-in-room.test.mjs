/* global process, fetch */
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { scriptRouter } from '../dist/scripts/script-api.js';
import { roomRouter } from '../dist/room-api.js';
import { errorHandler } from '../dist/errors.js';

const OWNER = '11111111-1111-4111-8111-111111111111';
const SCRIPT = '33333333-3333-4333-8333-333333333333';

async function withServer(app, fn) {
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try { await fn(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

/** 假的 Prisma：只提供刪除劇本會用到的方法，記錄查詢條件。 */
function fakeScriptDb(activeRooms) {
  const calls = { roomCount: null, updated: false };
  const tx = {
    script: {
      findUnique: async () => ({ id: SCRIPT, ownerId: OWNER, status: 'published', deletedAt: null }),
      update: async () => { calls.updated = true; return {}; },
    },
    room: { count: async (args) => { calls.roomCount = args; return activeRooms; } },
  };
  return { db: { $transaction: (fn) => fn(tx) }, calls };
}

test('等待中或跑團中的房間在用的劇本不能刪除', async () => {
  const { db, calls } = fakeScriptDb(1);
  const app = express(); app.use('/api/v1/scripts', scriptRouter(db, OWNER));
  await withServer(app, async (origin) => {
    const response = await fetch(`${origin}/api/v1/scripts/${SCRIPT}`, { method: 'DELETE' });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: { code: 'conflict', message: '這個劇本正在房間中使用，無法刪除' } });
  });
  assert.equal(calls.updated, false);
  assert.deepEqual(calls.roomCount, { where: { scriptId: SCRIPT, status: { in: ['waiting', 'playing'] }, deletedAt: null } });
});

test('沒有進行中房間使用的劇本可以刪除', async () => {
  const { db, calls } = fakeScriptDb(0);
  const app = express(); app.use('/api/v1/scripts', scriptRouter(db, OWNER));
  await withServer(app, async (origin) => {
    const response = await fetch(`${origin}/api/v1/scripts/${SCRIPT}`, { method: 'DELETE' });
    assert.equal(response.status, 204);
  });
  assert.equal(calls.updated, true);
});

test('房間的劇本已被刪除時不能開始跑團', async () => {
  process.env.ROOM_DEV_AUTH = 'true';
  const room = { id: '44444444-4444-4444-8444-444444444444', room_code: 'A7F3K9', gm_id: OWNER, script_id: SCRIPT, rule_system: 'CoC 7e', status: 'waiting', max_players: 4, settings: {} };
  let started = false;
  let scriptQuery;
  const client = {
    $queryRaw: async (statement) => (statement.sql.includes('FROM rooms') ? [room] : [{ total: 1, ready: 1 }]),
    $executeRaw: async () => 0,
    script: { findFirst: async (args) => { scriptQuery = args; return null; }, updateMany: async () => ({ count: 0 }) },
    room: { update: async () => { started = true; return {}; } },
    roomScene: {},
  };
  const db = { $transaction: (fn) => fn(client) };
  const app = express(); app.use(express.json()); app.use('/api/v1/rooms', roomRouter(db));
  try {
    await withServer(app, async (origin) => {
      const response = await fetch(`${origin}/api/v1/rooms/A7F3K9/start`, { method: 'POST', headers: { 'x-dev-user-id': OWNER } });
      assert.equal(response.status, 409);
      assert.deepEqual(await response.json(), { error: { code: 'conflict', message: '這個房間的劇本已被刪除，請重新選擇劇本' } });
    });
  } finally { delete process.env.ROOM_DEV_AUTH; }
  assert.equal(started, false);
  assert.deepEqual(scriptQuery, { where: { id: SCRIPT, deletedAt: null }, select: { id: true } });
});

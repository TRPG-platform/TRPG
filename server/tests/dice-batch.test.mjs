/* global fetch */
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { diceRouter } from '../src/game-interaction/routes/dice.ts';
import { errorHandler } from '../src/errors.ts';

test('多次擲骰一個交易保存各次結果，錯誤算式不產生紀錄', async () => {
  const rows = [];
  let transactions = 0;
  const tx = { $queryRaw: async () => [], diceRoll: { findFirst: async () => null, create: async ({ data }) => {
    const row = { ...data, id: `row-${rows.length}`, characterId: null, skillId: null, skillName: null,
      target: null, difficulty: null, bonusDice: null, resultLevel: null, resultLabel: null,
      isPassed: null, createdAt: new Date() };
    rows.push(row);
    return row;
  } } };
  const db = { $transaction: async (fn) => { transactions += 1; return fn(tx); } };
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    res.locals.room = { roomId: 'room', userId: 'player', isGm: false,
      rules: { gmId: 'gm', allowGmToPlayerWhispers: true, allowPlayerToPlayerWhispers: true } };
    next();
  });
  app.use('/dice', diceRouter(db, () => 2));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}/dice/batch`;
    const send = (body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const result = await send({ expression: '3d6', rounds: 2, isHidden: true });
    assert.equal(result.status, 201);
    const body = await result.json();
    assert.deepEqual(body.map((item) => item.total), [6, 6]);
    assert.deepEqual(body.map((item) => item.detail.batchIndex), [0, 1]);
    assert.equal(body[0].detail.batchId, body[1].detail.batchId);
    assert.equal(transactions, 1);
    const invalid = await send({ expression: '150d6+150d6', rounds: 2 });
    assert.equal(invalid.status, 400);
    assert.equal(rows.length, 2);
  } finally { await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
});

test('別人公開擲骰的動畫還沒播完時，其他人不能擲骰（暗骰不擋）', async () => {
  const locks = [];
  const queries = [];
  let busy = true;
  const tx = {
    $queryRaw: async (strings, ...values) => { locks.push(values); return []; },
    diceRoll: {
      findFirst: async (args) => { queries.push(args.where); return busy ? { id: 'other-roll' } : null; },
      create: async ({ data }) => ({ ...data, id: 'row', characterId: null, skillId: null, skillName: null,
        target: null, difficulty: null, bonusDice: null, resultLevel: null, resultLabel: null,
        isPassed: null, createdAt: new Date() }),
    },
  };
  const db = { $transaction: async (fn) => fn(tx) };
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    res.locals.room = { roomId: 'room', userId: 'player', isGm: false,
      rules: { gmId: 'gm', allowGmToPlayerWhispers: true, allowPlayerToPlayerWhispers: true } };
    next();
  });
  app.use('/dice', diceRouter(db, () => 2));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}/dice`;
    const send = (path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    let response = await send('', { expression: '1d100' });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error.code, 'dice-busy');
    response = await send('/batch', { expression: '3d6', rounds: 2 });
    assert.equal(response.status, 409);
    // 同一個房間先排隊再檢查；只看別人、公開、最近的擲骰
    assert.deepEqual(locks.map((values) => values[0]), ['room', 'room']);
    assert.equal(queries[0].roomId, 'room');
    assert.equal(queries[0].isHidden, false);
    assert.deepEqual(queries[0].rollerId, { not: 'player' });
    assert.ok(Date.now() - queries[0].createdAt.gt.getTime() <= 3000 + 50);
    busy = false;
    response = await send('', { expression: '1d100' });
    assert.equal(response.status, 201);
  } finally { await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
});

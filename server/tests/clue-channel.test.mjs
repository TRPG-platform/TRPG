/* global fetch */
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { messagesRouter } from '../src/game-interaction/routes/messages.ts';
import { errorHandler } from '../src/errors.ts';

test('只有 GM 能發布線索，同房玩家可以讀取', async () => {
  const records = [];
  const db = { message: {
    count: async () => 0,
    create: async ({ data }) => {
      const row = { ...data, id: '11111111-1111-4111-8111-111111111111', createdAt: new Date(), editedAt: null, deletedAt: null };
      records.push(row); return row;
    },
    findMany: async ({ where }) => records.filter((row) => row.channel === where.channel),
    findFirst: async ({ where }) => records.find((row) => row.id === where.id) ?? null,
  } };
  const app = express(); app.use(express.json());
  app.use((req, res, next) => {
    const isGm = req.headers['x-test-role'] === 'gm';
    res.locals.room = { roomId: 'room', userId: isGm ? 'gm' : 'player', isGm,
      rules: { gmId: 'gm', allowGmToPlayerWhispers: true, allowPlayerToPlayerWhispers: true } };
    next();
  });
  app.use('/messages', messagesRouter(db)); app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}/messages`;
    const send = (role) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-test-role': role }, body: JSON.stringify({ channel: 'clue', body: '第一條線索' }) });
    assert.equal((await send('player')).status, 403);
    assert.equal((await send('gm')).status, 201);
    const response = await fetch(`${url}?channel=clue`, { headers: { 'x-test-role': 'player' } });
    assert.equal(response.status, 200);
    assert.equal((await response.json())[0].body, '第一條線索');
    const id = records[0].id;
    assert.equal((await fetch(`${url}/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-test-role': 'player' }, body: JSON.stringify({ body: '試圖修改' }) })).status, 403);
    assert.equal((await fetch(`${url}/${id}`, { method: 'DELETE', headers: { 'x-test-role': 'player' } })).status, 403);
  } finally { await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
});

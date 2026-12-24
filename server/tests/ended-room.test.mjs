/* global fetch, process */
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { requireMember } from '../src/game-interaction/http.ts';
import { errorHandler } from '../src/errors.ts';

test('結束的房間不能新增訊息等操作，但既有資料仍可讀取', async () => {
  process.env.NODE_ENV = 'test';
  process.env.ROOM_DEV_AUTH = 'true';
  const id = '11111111-1111-4111-8111-111111111111';
  const db = {
    room: { findFirst: async () => ({ id, gmId: id, status: 'ended', settings: {} }) },
    roomMember: { findUnique: async () => ({ userId: id }) },
  };
  const app = express();
  app.use('/rooms/:roomCode', requireMember(db), (_req, res) => res.json({ ok: true }));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}/rooms/ABC123`;
    const headers = { 'x-dev-user-id': id };
    assert.equal((await fetch(url, { headers })).status, 200);
    assert.equal((await fetch(url, { method: 'POST', headers })).status, 409);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    delete process.env.ROOM_DEV_AUTH;
    delete process.env.NODE_ENV;
  }
});

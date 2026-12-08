import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { scriptRouter, scriptError } from '../server/src/scripts/script-api.ts';

test('favorites are idempotent, owner scoped and do not edit scripts', async () => {
  const records = new Map([['seventh', { id: 'seventh', ownerId: 'a', updatedAt: 'unchanged' }],
    ['foreign', { id: 'foreign', ownerId: 'b' }]]);
  const favorites = new Set();
  const prisma = {
    script: { findUnique: async ({ where }) => records.get(where.id) ?? null },
    scriptFavorite: {
      findMany: async ({ where }) => [...favorites].map(key => key.split(':'))
        .filter(([user, id]) => user === where.userId && records.get(id)?.ownerId === where.script.ownerId)
        .map(([, id]) => ({ scriptId: id })),
      upsert: async ({ create }) => favorites.add(`${create.userId}:${create.scriptId}`),
      deleteMany: async ({ where }) => favorites.delete(`${where.userId}:${where.scriptId}`),
    },
    $transaction: async callback => callback(prisma),
  };
  const app = express();
  app.use('/a', scriptRouter(prisma, 'a'));
  app.use('/b', scriptRouter(prisma, 'b'));
  app.use((error, _req, res, next) => { void next; const result = scriptError(error); res.status(result.status).json({ error: result.message }); });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method = 'GET') => globalThis.fetch(base + path, { method });
  try {
    assert.deepEqual(await (await send('/a/favorites')).json(), { ids: [] });
    assert.equal((await send('/a/seventh/favorite', 'PUT')).status, 204);
    assert.equal((await send('/a/seventh/favorite', 'PUT')).status, 204);
    assert.deepEqual(await (await send('/a/favorites')).json(), { ids: ['seventh'] });
    assert.deepEqual(await (await send('/b/favorites')).json(), { ids: [] });
    for (const method of ['PUT', 'DELETE']) {
      assert.equal((await send('/b/seventh/favorite', method)).status, 403);
      assert.equal((await send('/a/missing/favorite', method)).status, 404);
    }
    assert.equal((await send('/a/seventh/favorite', 'DELETE')).status, 204);
    assert.equal((await send('/a/seventh/favorite', 'DELETE')).status, 204);
    assert.deepEqual(await (await send('/a/favorites')).json(), { ids: [] });
    assert.equal(records.get('seventh').updatedAt, 'unchanged');
  } finally { await new Promise(resolve => server.close(resolve)); }
});

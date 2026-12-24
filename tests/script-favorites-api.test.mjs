import { errorHandler } from '../server/src/errors.ts';
import { scriptBodyError } from '../server/src/scripts/script-body-error.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { scriptRouter } from '../server/src/scripts/script-api.ts';

test('favorites are idempotent, owner scoped and do not edit scripts', async () => {
  const records = new Map([['00000000-0000-4000-8000-000000000001', { id: '00000000-0000-4000-8000-000000000001', ownerId: 'a', deletedAt: null, updatedAt: 'unchanged' }],
    ['00000000-0000-4000-8000-000000000002', { id: '00000000-0000-4000-8000-000000000002', ownerId: 'b', deletedAt: null }]]);
  const favorites = new Set();
  const prisma = {
    script: { findUnique: async ({ where }) => {
      assert.equal(where.deletedAt, null);
      const row = records.get(where.id);
      return row && row.ownerId === where.ownerId && row.deletedAt === null ? row : null;
    } },
    scriptFavorite: {
      findMany: async ({ where }) => [...favorites].map(key => key.split(':'))
        .filter(([user, id]) => user === where.userId && records.get(id)?.ownerId === where.script.ownerId && records.get(id)?.deletedAt === where.script.deletedAt)
        .map(([, id]) => ({ scriptId: id })),
      upsert: async ({ create }) => favorites.add(`${create.userId}:${create.scriptId}`),
      deleteMany: async ({ where }) => favorites.delete(`${where.userId}:${where.scriptId}`),
    },
    $transaction: async callback => callback(prisma),
  };
  const app = express();
  app.use('/a', scriptRouter(prisma, 'a'));
  app.use('/b', scriptRouter(prisma, 'b'));
  app.use(scriptBodyError, errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method = 'GET') => globalThis.fetch(base + path, { method });
  try {
    assert.deepEqual(await (await send('/a/favorites')).json(), { ids: [] });
    assert.equal((await send('/a/00000000-0000-4000-8000-000000000001/favorite', 'PUT')).status, 204);
    assert.equal((await send('/a/00000000-0000-4000-8000-000000000001/favorite', 'PUT')).status, 204);
    assert.deepEqual(await (await send('/a/favorites')).json(), { ids: ['00000000-0000-4000-8000-000000000001'] });
    assert.deepEqual(await (await send('/b/favorites')).json(), { ids: [] });
    for (const method of ['PUT', 'DELETE']) {
      assert.equal((await send('/b/00000000-0000-4000-8000-000000000001/favorite', method)).status, 404);
      assert.equal((await send('/a/00000000-0000-4000-8000-000000000003/favorite', method)).status, 404);
    }
    assert.equal((await send('/a/00000000-0000-4000-8000-000000000001/favorite', 'DELETE')).status, 204);
    assert.equal((await send('/a/00000000-0000-4000-8000-000000000001/favorite', 'DELETE')).status, 204);
    assert.deepEqual(await (await send('/a/favorites')).json(), { ids: [] });
    assert.equal(records.get('00000000-0000-4000-8000-000000000001').updatedAt, 'unchanged');
    await send('/a/00000000-0000-4000-8000-000000000001/favorite', 'PUT');
    records.get('00000000-0000-4000-8000-000000000001').deletedAt = new Date();
    assert.deepEqual(await (await send('/a/favorites')).json(), { ids: [] });
    for (const method of ['PUT', 'DELETE']) {
      const response = await send('/a/00000000-0000-4000-8000-000000000001/favorite', method);
      assert.equal(response.status, 404);
      assert.equal((await response.json()).error.code, 'not-found');
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
});

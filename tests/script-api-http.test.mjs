import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { scriptRouter, scriptError } from '../server/src/scripts/script-api.ts';

test('HTTP CRUD validates bodies, preserves publication and isolates owners', async () => {
  const records = new Map();
  const script = {
    create: async ({ data }) => {
      const row = { id: String(records.size + 1), ruleSystem: 'CoC 7e', category: '', synopsis: '', coverUrl: null, tags: [], createdAt: new Date(), updatedAt: new Date(), playerMin: null, playerMax: null,
        estimatedHoursMin: null, estimatedHoursMax: null, ...data };
      records.set(row.id, row); return row;
    },
    findUnique: async ({ where }) => records.get(where.id) ?? null,
    update: async ({ where, data }) => {
      const row = { ...records.get(where.id), ...data }; records.set(row.id, row); return row;
    },
    delete: async ({ where }) => records.delete(where.id),
  };
  const prisma = { script, $transaction: async fn => fn(prisma) };
  const app = express();
  app.use(express.json(), scriptRouter(prisma, 'local-a'));
  app.use((error, _req, res, next) => {
    void next;
    const result = scriptError(error); res.status(result.status).json({ error: result.message });
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method, body) => globalThis.fetch(url + path, { method,
    headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  try {
    assert.equal((await send('/', 'POST', { ownerId: 'spoof' })).status, 400);
    assert.equal((await send('/', 'POST', { content: null })).status, 400);
    assert.equal((await send('/', 'POST', { playerMin: 6, playerMax: 2 })).status, 400);
    const created = await send('/', 'POST', { title: 'Test' });
    assert.equal(created.status, 201);
    const row = await created.json();
    assert.equal(row.ownerId, 'local-a'); assert.equal(row.status, 'draft');
    for (const invalid of [{ title: 'x'.repeat(21) }, { playerMin: 9, playerMax: 2 },
      { synopsis: 'x'.repeat(501) }, { tags: Array(6).fill('test') }]) {
      assert.equal((await send(`/${row.id}`, 'PATCH', invalid)).status, 400);
      assert.equal((await (await send(`/${row.id}`, 'GET')).json()).title, row.title);
    }
    assert.equal((await (await send(`/${row.id}`, 'PATCH', { publish: true })).json()).status, 'published');
    assert.equal((await (await send(`/${row.id}`, 'PATCH', { title: 'Edited' })).json()).status, 'published');
    assert.equal((await send(`/${row.id}`, 'PATCH', { status: 'completed' })).status, 400);
    records.set('foreign', { ...row, id: 'foreign', ownerId: 'local-b' });
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      assert.equal((await send('/foreign', method, method === 'PATCH' ? {} : undefined)).status, 403);
    }
    records.set('active', { ...row, id: 'active', status: 'in_progress' });
    assert.equal((await send('/active', 'DELETE')).status, 409);
    assert.equal((await send(`/${row.id}`, 'DELETE')).status, 204);
    assert.equal((await send(`/${row.id}`, 'GET')).status, 404);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

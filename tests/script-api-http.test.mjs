import { errorHandler } from '../server/src/errors.ts';
import { scriptBodyError } from '../server/src/scripts/script-body-error.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { scriptRouter } from '../server/src/scripts/script-api.ts';

test('HTTP CRUD validates bodies, preserves publication and isolates owners', async () => {
  const records = new Map();
  const script = {
    create: async ({ data }) => {
      const row = { id: `00000000-0000-4000-8000-${String(records.size + 1).padStart(12, '0')}`, ruleSystem: 'CoC 7e', category: '', synopsis: '', coverUrl: null, tags: [], createdAt: new Date(), updatedAt: new Date(), deletedAt: null, playerMin: null, playerMax: null,
        estimatedHoursMin: null, estimatedHoursMax: null, ...data };
      records.set(row.id, row); return row;
    },
    findUnique: async ({ where }) => {
      assert.equal(where.deletedAt, null);
      assert.equal(where.ownerId, 'local-a');
      const row = records.get(where.id);
      return row && row.deletedAt === null && row.ownerId === where.ownerId ? row : null;
    },
    update: async ({ where, data }) => {
      const row = { ...records.get(where.id), ...data }; records.set(row.id, row); return row;
    },
    delete: async () => { throw new Error('Hard deletion is forbidden'); },
  };
  const prisma = { script, room: { count: async () => 0 }, $transaction: async fn => fn(prisma) };
  const app = express();
  app.use(express.json(), scriptRouter(prisma, 'local-a'));
  app.use(scriptBodyError, errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method, body) => globalThis.fetch(url + path, { method,
    headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  try {
    const bad = await send('/', 'POST', { ownerId: 'spoof' });
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).error.code, 'validation');
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      const invalid = await send('/invalid-uuid', method, method === 'PATCH' ? {} : undefined);
      assert.equal(invalid.status, 404);
      assert.deepEqual(await invalid.json(), { error: { code: 'not-found', message: 'Script not found' } });
    }
    const malformed = await globalThis.fetch(url + '/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
    assert.equal(malformed.status, 400);
    assert.equal((await malformed.json()).error.code, 'validation');
    assert.equal((await send('/', 'POST', { content: null })).status, 400);
    assert.equal((await send('/', 'POST', { playerMin: 6, playerMax: 2 })).status, 400);
    const created = await send('/', 'POST', { title: 'Test', synopsis: 'Synopsis', coverUrl: 'https://example.test/cover.png', content: {
      chapters: [{id: 'first', name: 'First', notes: ''}], scenes: [{id:'scene',name:'Scene',notes:'',imageUrl:'https://example.test/scene.png'}], npcs: [],
    } });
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
    records.set('00000000-0000-4000-8000-000000000099', { ...row, deletedAt: null, id: '00000000-0000-4000-8000-000000000099', ownerId: 'local-b' });
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      assert.equal((await send('/00000000-0000-4000-8000-000000000099', method, method === 'PATCH' ? {} : undefined)).status, 404);
    }
    records.set('00000000-0000-4000-8000-000000000098', { ...row, deletedAt: null, id: '00000000-0000-4000-8000-000000000098', status: 'in_progress' });
    assert.equal((await send('/00000000-0000-4000-8000-000000000098', 'DELETE')).status, 409);
    assert.equal((await send(`/${row.id}`, 'DELETE')).status, 204);
    assert.equal((await send(`/${row.id}`, 'GET')).status, 404);
    assert.ok(records.get(row.id).deletedAt instanceof Date);
    assert.equal(records.get(row.id).title, 'Edited');
    for (const method of ['PATCH', 'DELETE']) {
      assert.equal((await send(`/${row.id}`, method, method === 'PATCH' ? { title: 'Revived' } : undefined)).status, 404);
    }
    assert.equal(records.get(row.id).title, 'Edited');
  } finally { await new Promise(resolve => server.close(resolve)); }
});

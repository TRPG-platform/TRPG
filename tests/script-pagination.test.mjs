import test from 'node:test';
import { URL } from 'node:url';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import express from 'express';
import { scriptRouter } from '../server/src/scripts/script-api.ts';
import { errorHandler } from '../server/src/errors.ts';

test('seventh passenger pagination preserves owner scope, totals and page boundaries', async () => {
  const fixture = JSON.parse(await readFile(new URL('./fixtures/seventh-passenger.json', import.meta.url), 'utf8'));
  const records = Array.from({ length: 10 }, (_, index) => ({ ...fixture,
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    ownerId: index === 8 ? 'other' : 'owner', deletedAt: index === 9 ? new Date() : null, status: 'draft', coverUrl: fixture.coverUrl ?? null,
    createdAt: new Date('2026-12-01T00:00:00Z'), updatedAt: new Date('2026-12-01T00:00:00Z'),
  }));
  const calls = [];
  const prisma = {
    script: {
      findMany: async options => {
        assert.equal(options.where.deletedAt, null);
        calls.push(options);
        return records.filter(row => row.ownerId === options.where.ownerId && row.deletedAt === options.where.deletedAt)
          .sort((a, b) => a.id.localeCompare(b.id)).slice(options.skip, options.skip + options.take);
      },
      count: async ({ where }) => records.filter(row => row.ownerId === where.ownerId && row.deletedAt === where.deletedAt).length,
    },
    $transaction: async queries => Promise.all(queries),
  };
  const app = express();
  app.use('/scripts', scriptRouter(prisma, 'owner'));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const get = query => globalThis.fetch(`http://127.0.0.1:${server.address().port}/scripts${query}`);
  try {
    const defaults = await (await get('')).json();
    assert.equal(defaults.page, 1);
    assert.equal(defaults.pageSize, 4);
    assert.equal(defaults.total, 8);
    assert.deepEqual(defaults.items.map(row => row.id), records.slice(0, 4).map(row => row.id));
    const first = await (await get('?page=1&pageSize=3')).json();
    const second = await (await get('?page=2&pageSize=3')).json();
    const last = await (await get('?page=3&pageSize=3')).json();
    assert.deepEqual([...first.items, ...second.items, ...last.items].map(row => row.id), records.slice(0, 8).map(row => row.id));
    assert.equal(second.pageSize, 3);
    assert.equal(last.total, 8);
    assert.deepEqual(calls[2].orderBy, [{ updatedAt: 'desc' }, { id: 'asc' }]);
    const beyond = await (await get('?page=4&pageSize=3')).json();
    assert.deepEqual(beyond.items, []);
    assert.equal(beyond.total, 8);
    assert.equal((await (await get('?pageSize=1')).json()).items.length, 1);
    assert.equal((await (await get('?pageSize=100&sort=createdAt')).json()).items.length, 8);
    assert.deepEqual(calls.at(-1).orderBy, [{ createdAt: 'desc' }, { id: 'asc' }]);
    const beforeInvalid = calls.length;
    for (const query of ['pageSize=0', 'pageSize=-1', 'pageSize=1.5', 'pageSize=101',
      'pageSize=', 'pageSize=abc', 'pageSize=01', 'pageSize=1e2', 'pageSize=9007199254740992',
      'pageSize=2&pageSize=3', 'pageSize[x]=2', 'page=0', 'page=1000001', 'page=1&page=2']) {
      const response = await get('?' + query);
      assert.equal(response.status, 400, query);
      assert.equal((await response.json()).error.code, 'validation', query);
    }
    assert.equal(calls.length, beforeInvalid, 'invalid parameters must not query storage');
  } finally { await new Promise(resolve => server.close(resolve)); }
});

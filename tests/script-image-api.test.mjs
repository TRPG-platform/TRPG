import { errorHandler, notFound } from '../server/src/errors.ts';
import { scriptBodyError } from '../server/src/scripts/script-body-error.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import express from 'express';
import { scriptImageRouter } from '../server/src/scripts/script-image-api.ts';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZioAAAAASUVORK5CYII=', 'base64');

test('image upload validates bytes, persists files and separates owners', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'takoyaki-upload-test-'));
  const app = express();
  app.use('/api/v1/scripts/images', scriptImageRouter(directory, 'test-a'));
  app.use(['/api/script-images', '/api/v1/script-images'], scriptImageRouter(directory, 'test-a', true));
  app.use('/other', scriptImageRouter(directory, 'test-b'));

  app.use('/reload', scriptImageRouter(directory, 'test-a'));
  app.use(notFound, scriptBodyError, errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const upload = (bytes, kind = 'entry') => globalThis.fetch(`${base}/api/v1/scripts/images/${kind}`, {
    method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: bytes,
  });
  try {
    const invalid = await upload(Buffer.from('<svg/>'));
    assert.equal(invalid.status, 415);
    assert.equal((await invalid.json()).error.code, 'unsupported-image');
    assert.equal((await upload(Buffer.alloc(0))).status, 400);
    assert.equal((await upload(Buffer.alloc(2 * 1024 * 1024 + 1))).status, 413);
    assert.equal((await upload(png, 'unknown')).status, 400);
    const response = await upload(png, 'cover');
    assert.equal(response.status, 201);
    const { url } = await response.json();
    assert.ok(url.startsWith('/api/v1/scripts/images/'));
    for (const prefix of ['/api/script-images', '/api/v1/script-images']) {
      const legacy = url.replace('/api/v1/scripts/images', prefix);
      assert.equal((await globalThis.fetch(base + legacy)).status, 200);
      assert.equal((await globalThis.fetch(base + prefix + '/entry', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: png })).status, 404);
    }
    const read = await globalThis.fetch(base + url);
    assert.equal(read.headers.get('content-type'), 'image/png');
    assert.equal(read.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(Buffer.from(await read.arrayBuffer()), png);
    assert.equal((await globalThis.fetch(base + url.replace('/api/v1/scripts/images', '/other'))).status, 404);
    // A new router instance reads the same persisted file (not process memory).
    assert.equal((await globalThis.fetch(base + url.replace('/api/v1/scripts/images', '/reload'))).status, 200);
    assert.equal((await globalThis.fetch(base + '/api/v1/scripts/images/not-a-valid-name.png')).status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
    assert.ok(directory.startsWith(join(tmpdir(), 'takoyaki-upload-test-')));
    await rm(directory, { recursive: true, force: true });
  }
});

import fs from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';

const source = stripTypeScriptTypes(fs.readFileSync(
  new URL('../client/src/data/scriptImages.ts', import.meta.url), 'utf8',
).replace(/^import .*;\n/gm, '').replace(/^export /gm, ''));

test('script images: API mode uploads without using IndexedDB', async () => {
  const file = { type: 'image/png', size: 100 };
  const calls = [];
  const context = vm.createContext({ dataSource: 'api', file,
    uploadScriptImage: async (image, kind) => { calls.push({ image, kind }); return '/api/script-images/test.png'; },
  });
  vm.runInContext(source, context);
  assert.equal(await vm.runInContext('storeScriptImage(file)', context), '/api/script-images/test.png');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].image, file);
  assert.equal(calls[0].kind, 'entry');
});

test('script images: validates image type and size without adding packages', () => {
  const context = vm.createContext({});
  vm.runInContext(source, context);
  for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
    context.file = { type, size: 2 * 1024 * 1024 };
    assert.doesNotThrow(() => vm.runInContext('validateScriptImage(file)', context));
  }
  for (const file of [
    { type: 'image/svg+xml', size: 100 },
    { type: 'text/html', size: 100 },
    { type: 'image/png', size: 0 },
    { type: 'image/png', size: 2 * 1024 * 1024 + 1 },
  ]) {
    context.file = file;
    assert.throws(() => vm.runInContext('validateScriptImage(file)', context));
  }
});

test('script images: unavailable browser storage reports a failure', async () => {
  const context = vm.createContext({ dataSource: 'mock', file: { type: 'image/png', size: 100 } });
  vm.runInContext(source, context);
  await assert.rejects(vm.runInContext('storeScriptImage(file)', context), /無法使用圖片儲存空間/);
});

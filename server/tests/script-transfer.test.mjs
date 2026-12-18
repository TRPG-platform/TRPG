import { URL } from 'node:url';
/* global fetch, structuredClone */
import { Buffer } from 'node:buffer';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { scriptTransferRouter, scriptSharePreviewRouter, parseScriptPackage } from '../src/scripts/script-transfer.ts';
import { errorHandler } from '../src/errors.ts';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3XcAAAAASUVORK5CYII=', 'base64');
const A = randomUUID(), B = randomUUID();
const imageFolder = (root, owner) => join(root, 'script-images', createHash('sha256').update(owner).digest('hex'));

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'takoyaki-transfer-'));
  const records = new Map();
  let failCreateAt = 0, writes = 0;
  const db = {
    user: { findFirst: async ({ where }) => ['deleted'].includes(where.id) ? null : { id: where.id } },
    script: {
      findMany: async ({ where }) => [...records.values()].filter(row => where.id.in.includes(row.id) && row.ownerId === where.ownerId && !row.deletedAt),
      create: async ({ data }) => {
        writes++;
        if (failCreateAt && writes === failCreateAt) throw new Error('simulated write failure');
        const row = { id: randomUUID(), ...structuredClone(data) }; records.set(row.id, row); return row;
      },
    },
    $transaction: async fn => {
      const before = new Map(records);
      try { return await fn(db); } catch (error) { records.clear(); for (const [id, row] of before) records.set(id, row); throw error; }
    },
  };
  const app = express(); app.use(express.json({ limit: '1mb' }));
  app.use('/transfer/preview', scriptSharePreviewRouter(db, root));
  app.use('/transfer', (req, res, next) => {
    const owner = req.header('x-test-user');
    if (!owner) return res.sendStatus(401);
    return scriptTransferRouter(db, owner, root)(req, res, next);
  });
  app.use('/api/uploads', express.static(root, { dotfiles: 'deny' }));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(root, { recursive: true, force: true }); });
  async function call(path, method = 'GET', value, owner = A, binary = false) {
    const headers = { ...(owner ? { 'x-test-user': owner } : {}) };
    if (value !== undefined) headers['content-type'] = binary ? 'application/octet-stream' : 'application/json';
    return fetch(`http://127.0.0.1:${server.address().port}/transfer${path}`, { method, headers, ...(value === undefined ? {} : { body: binary ? JSON.stringify(value) : JSON.stringify(value) }) });
  }
  const chapter = randomUUID(), scene = randomUUID();
  const files = Array.from({ length: 3 }, () => randomUUID() + '.png');
  await mkdir(imageFolder(root, A), { recursive: true });
  for (const file of files) await writeFile(join(imageFolder(root, A), file), PNG);
  const image = index => '/api/v1/scripts/images/' + files[index];
  const source = { id: randomUUID(), ownerId: A, title: '測試劇本', synopsis: '測試簡介', category: '調查劇本', ruleSystem: 'CoC 7e', tags: ['測試'], playerMin: 1, playerMax: 6, estimatedHoursMin: null, estimatedHoursMax: null, coverUrl: image(0), status: 'published', deletedAt: null, createdAt: new Date(), updatedAt: new Date(), content: { chapters: [{ id: chapter, name: '第一章', notes: '章節文本' }], scenes: [{ id: scene, chapterId: chapter, name: '場景', notes: '場景文本', imageUrl: image(1), actions: [{ id: randomUUID(), action: '調查', content: '找到線索' }] }, { id: randomUUID(), parentId: scene, chapterId: chapter, name: '調查處', notes: '細節' }], npcs: [{ id: randomUUID(), name: 'NPC', notes: '秘密', imageUrl: image(2) }] } };
  records.set(source.id, source);
  const pack = async () => (await call('/export', 'POST', { ids: [source.id] })).json();
  return { root, records, source, call, pack, failAfter: n => { writes = 0; failCreateAt = n; } };
}

test('完整匯出包含封面、場景、NPC 圖片與章節；匯入是新的私人草稿且 bytes 一致', async t => {
  const { root, source, records, call, pack } = await setup(t);
  const value = await pack();
  assert.equal(value.images.length, 3);
  assert.equal(value.scripts[0].ownerId, undefined); assert.equal(value.scripts[0].id, undefined); assert.equal(value.scripts[0].status, undefined);
  const imported = await call('/import', 'POST', value, B, true); assert.equal(imported.status, 201);
  const { ids, count } = await imported.json(); assert.equal(count, 1);
  const draft = records.get(ids[0]); assert.notEqual(draft.id, source.id); assert.equal(draft.ownerId, B); assert.equal(draft.status, 'draft');
  assert.deepEqual(draft.content.chapters, source.content.chapters);
  assert.deepEqual(draft.content.scenes[0].actions, source.content.scenes[0].actions);
  assert.equal(draft.content.scenes[1].parentId, draft.content.scenes[0].id);
  for (const url of [draft.coverUrl, draft.content.scenes[0].imageUrl, draft.content.npcs[0].imageUrl]) assert.deepEqual(await readFile(join(imageFolder(root, B), url.split('/').at(-1))), PNG);
  assert.equal(source.status, 'published');
});

test('來源權限：未登入、別人的劇本、重複 id 都不能匯出或建立分享', async t => {
  const { source, call } = await setup(t);
  assert.equal((await call('/export', 'POST', { ids: [source.id] }, '')).status, 401);
  for (const endpoint of ['/export', '/shares']) assert.equal((await call(endpoint, 'POST', { ids: [source.id] }, B)).status, 404);
  assert.equal((await call('/export', 'POST', { ids: [source.id, source.id] })).status, 400);
});

test('分享是快照：另一個登入者確認複製，作者修改不影響快照；只有作者能撤銷', async t => {
  const { call, records, source } = await setup(t);
  const created = await call('/shares', 'POST', { ids: [source.id] }); assert.equal(created.status, 201);
  const { token } = await created.json(); assert.match(token, /^[a-f0-9]{64}$/);
  const blockedStatic = await fetch(`http://127.0.0.1:${(new URL((await call('/shares/' + token)).url)).port}/api/uploads/.script-shares/${token}.json`);
  assert.notEqual(blockedStatic.status, 200);
  assert.equal((await call('/shares/' + token, 'GET', undefined, '')).status, 401);
  source.title = '後來修改';
  assert.deepEqual((await (await call('/shares/' + token, 'GET', undefined, B)).json()).titles, ['測試劇本']);
  assert.equal((await call('/shares/' + token, 'DELETE', undefined, B)).status, 404);
  const imported = await call('/shares/' + token + '/import', 'POST', undefined, B); assert.equal(imported.status, 201);
  const { ids } = await imported.json(); assert.equal(records.get(ids[0]).title, '測試劇本');
  assert.equal((await call('/shares/' + token, 'DELETE')).status, 204);
  assert.equal((await call('/shares/' + token, 'GET', undefined, B)).status, 404);
  assert.equal((await call('/shares/' + token + '/import', 'POST', undefined, B)).status, 404);
  assert.ok(records.has(ids[0]));
});

test('完整驗證先於寫入：壞圖片、缺圖、不支援版本與跨章調查處都不建立劇本', async t => {
  const { pack, call, records, root } = await setup(t);
  const value = await pack();
  for (const corrupt of [
    x => { x.version = 2; },
    x => { x.images[0].data = Buffer.from('<script>bad</script>').toString('base64'); },
    x => { x.scripts[0].coverUrl = 'asset:missing'; },
    x => { x.scripts[0].content.scenes[1].chapterId = 'another-chapter'; },
    x => { x.scripts[0].coverUrl = 'file:///etc/passwd'; },
  ]) {
    const bad = structuredClone(value); corrupt(bad);
    assert.equal((await call('/import', 'POST', bad, B, true)).status, 400);
  }
  assert.equal(records.size, 1);
  await assert.rejects(readdir(imageFolder(root, B)), { code: 'ENOENT' });
});

test('整包 transaction 失敗時，不留下部分劇本與本次寫入圖片', async t => {
  const { pack, call, records, root, failAfter } = await setup(t);
  const value = await pack(); value.scripts.push(structuredClone(value.scripts[0])); failAfter(2);
  assert.equal((await call('/import', 'POST', value, B, true)).status, 500);
  assert.equal(records.size, 1); assert.deepEqual(await readdir(imageFolder(root, B)), []);
});

test('偽造匯入的 id、作者、遊玩狀態不能覆蓋原劇本；不向外站抓取圖片', async t => {
  const { pack, call, source, records } = await setup(t);
  const value = await pack(); Object.assign(value.scripts[0], { id: source.id, ownerId: A, status: 'completed' });
  const response = await call('/import', 'POST', value, B, true); assert.equal(response.status, 201);
  const { ids } = await response.json(); assert.equal(records.get(ids[0]).ownerId, B); assert.equal(records.get(ids[0]).status, 'draft');
  source.coverUrl = 'http://127.0.0.1:1/private'; assert.equal((await call('/export', 'POST', { ids: [source.id] })).status, 409);
  assert.equal(source.status, 'published');
});

test('損毀 JSON、無效 token、空包與超過選取數量均被拒絕', async t => {
  const { call, source } = await setup(t);
  assert.throws(() => parseScriptPackage({ format: 'takoyaki-scripts', version: 1, scripts: [], images: [] }));
  assert.equal((await call('/shares/not-a-token')).status, 404);
  assert.equal((await call('/export', 'POST', { ids: Array(21).fill(source.id) })).status, 400);
});


test('訪客只能預覽分享名稱，導入仍須登入且撤銷後無法預覽', async t => {
  const { call, source } = await setup(t);
  const share = await (await call('/shares', 'POST', { ids: [source.id] })).json();
  const preview = await call('/preview/'+share.token, 'GET', undefined, null);
  assert.equal(preview.status, 200);
  assert.deepEqual(await preview.json(), { titles: [source.title] });
  assert.equal((await call('/shares/'+share.token+'/import', 'POST', undefined, null)).status, 401);
  await call('/shares/'+share.token, 'DELETE');
  assert.equal((await call('/preview/'+share.token, 'GET', undefined, null)).status, 404);
});


test('導入與建立分享也拒絕尚未開放的 CoC 6e、CoC 5e', async t => {
  const { call, pack, source, records } = await setup(t);
  for (const ruleSystem of ['CoC 6e', 'CoC 5e']) {
    const value = await pack();
    value.scripts[0].ruleSystem = ruleSystem;
    const count = records.size;
    const response = await call('/import', 'POST', value, A, true);
    assert.equal(response.status, 400);
    assert.match((await response.json()).error.message, /目前僅支援 CoC 7e/);
    assert.equal(records.size, count);
    source.ruleSystem = ruleSystem;
    assert.equal((await call('/shares', 'POST', { ids: [source.id] })).status, 400);
    source.ruleSystem = 'CoC 7e';
  }
});

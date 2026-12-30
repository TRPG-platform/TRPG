/* global console, structuredClone */
import { Buffer } from 'node:buffer';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { URL } from 'node:url';
import { addSampleScripts } from '../src/scripts/sample-scripts.ts';
import { importScriptPackage } from '../src/scripts/script-transfer.ts';

// 新帳號自動加入範例劇本（#362）。用假的資料庫和暫存資料夾，不會碰到真的資料。
const SAMPLE = JSON.parse(
  await readFile(new URL('../assets/sample-scripts.json', import.meta.url), 'utf8'),
);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 每個新帳號都會存一份圖片，正式站硬碟只有 1 GB

async function setup(t, { failAt = 0 } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'takoyaki-sample-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const rows = [];
  let writes = 0;
  const db = {
    script: {
      create: async ({ data }) => {
        writes += 1;
        if (writes === failAt) throw new Error('simulated write failure');
        const row = { id: randomUUID(), ...data };
        rows.push(row);
        return row;
      },
    },
    $transaction: async (run) => {
      const before = rows.length;
      try {
        return await run(db);
      } catch (error) {
        rows.length = before;
        throw error;
      }
    },
  };
  const images = (userId) =>
    readdir(join(root, 'script-images', createHash('sha256').update(userId).digest('hex')));
  return { root, rows, db, images };
}

const imageUrls = (row) =>
  [
    row.coverUrl,
    ...[...row.content.scenes, ...row.content.npcs].map((entry) => entry.imageUrl),
  ].filter(Boolean);

test('新帳號拿到兩本已發布的範例劇本，圖片都存好', async (t) => {
  const { root, rows, db, images } = await setup(t);
  const userId = randomUUID();
  await addSampleScripts(db, userId, { root });

  assert.deepEqual(
    rows.map((row) => row.title),
    ['末班站的失物招領', '白雪之下'],
  );
  for (const row of rows) {
    assert.equal(row.ownerId, userId);
    assert.equal(row.status, 'published');
    assert.ok(row.tags.includes('範例'));
  }
  const saved = (await images(userId)).sort();
  const used = [...new Set(rows.flatMap(imageUrls))].map((url) => url.split('/').at(-1)).sort();
  assert.deepEqual(used, saved);
  assert.equal(saved.length, SAMPLE.images.length);
});

test('每個帳號各有一份，圖片不共用', async (t) => {
  const { root, rows, db } = await setup(t);
  await addSampleScripts(db, randomUUID(), { root });
  await addSampleScripts(db, randomUUID(), { root });

  const [first, second] = [rows.slice(0, 2), rows.slice(2)].map((list) => list.flatMap(imageUrls));
  assert.equal(second.length, first.length);
  assert.ok(first.every((url) => !second.includes(url)));
});

test('資料庫寫入失敗：不丟錯、留下紀錄，也不留下劇本和圖片', async (t) => {
  const { root, rows, db, images } = await setup(t, { failAt: 2 });
  const log = t.mock.method(console, 'error', () => {});
  const userId = randomUUID();
  await assert.doesNotReject(addSampleScripts(db, userId, { root }));

  assert.equal(log.mock.callCount(), 1);
  assert.deepEqual(rows, []);
  assert.deepEqual(await images(userId), []);
});

test('劇本包不見或壞掉：不丟錯，留下紀錄', async (t) => {
  const { root, rows, db } = await setup(t);
  const log = t.mock.method(console, 'error', () => {});
  const broken = join(root, 'broken.json');
  await writeFile(broken, '{');
  await addSampleScripts(db, randomUUID(), { root, file: join(root, 'missing.json') });
  await addSampleScripts(db, randomUUID(), { root, file: broken });

  assert.equal(log.mock.callCount(), 2);
  assert.deepEqual(rows, []);
});

test('玩家自己匯入劇本，狀態仍是草稿', async (t) => {
  const { root, rows, db } = await setup(t);
  await importScriptPackage(db, randomUUID(), structuredClone(SAMPLE), root);
  assert.deepEqual(
    rows.map((row) => row.status),
    ['draft', 'draft'],
  );
});

test('範例劇本的圖片合計不超過 4 MB', () => {
  const total = SAMPLE.images.reduce(
    (sum, image) => sum + Buffer.from(image.data, 'base64').length,
    0,
  );
  assert.ok(total <= MAX_IMAGE_BYTES, `目前 ${total} bytes`);
});

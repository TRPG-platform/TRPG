/* global fetch */
// NPC 圖片的顯示位置（docs/spectra/changes/script-scene-npc-management/npc-image-position.md）
// 執行：node --import tsx --test server/tests/npc-image-position.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import { errorHandler } from '../src/errors.ts';
import { messagesRouter } from '../src/game-interaction/routes/messages.ts';
import { scriptDetail } from '../src/scripts/script-serializer.ts';
import { validateScriptContent } from '../src/scripts/script-validation.ts';
import { IDS } from './fake-scene-db.mjs';

const npc = (changes) => ({ id: 'librarian', name: '圖書館員', notes: '', ...changes });
const content = (...npcs) => ({ chapters: [], scenes: [], npcs });

test('顯示位置要是 0–100 的 x 和 y，沒有設定也可以', () => {
  for (const imagePosition of [undefined, { x: 50, y: 0 }, { x: 0, y: 100 }, { x: 50, y: 34.5 }]) {
    assert.doesNotThrow(() => validateScriptContent(content(npc({ imagePosition }))));
  }
  for (const imagePosition of [null, 34, '50% 10%', [], {}, { x: 50 }, { x: 50, y: -1 }, { x: 101, y: 0 }, { x: 50, y: '10' }, { x: 50, y: NaN }]) {
    assert.throws(() => validateScriptContent(content(npc({ imagePosition }))), /顯示位置/);
  }
});

test('讀取劇本時帶回顯示位置，不帶多餘的欄位；舊劇本沒有這個欄位', () => {
  const now = new Date();
  const detail = scriptDetail({
    id: randomUUID(), ownerId: IDS.gm, title: '測試', ruleSystem: 'CoC 7e', category: '', synopsis: '', coverUrl: null,
    tags: [], playerMin: null, playerMax: null, estimatedHoursMin: null, estimatedHoursMax: null, status: 'draft',
    content: content(npc({ imagePosition: { x: 50, y: 34, zoom: 2 } }), npc({ id: 'cat', name: '黑貓' })),
    createdAt: now, updatedAt: now, deletedAt: null,
  });
  assert.deepEqual(detail.content.npcs[0].imagePosition, { x: 50, y: 34 });
  assert.equal('imagePosition' in detail.content.npcs[1], false);
});

test('NPC 發言和 GM 的 NPC 清單帶上顯示位置', async () => {
  const row = (changes) => ({
    id: randomUUID(), roomId: IDS.room, senderId: IDS.gm, channel: 'main', recipientId: null,
    speakerNpcId: null, speakerName: null, body: '鐘停了', imageId: null, imageMimeType: null,
    createdAt: new Date(), editedAt: null, deletedAt: null, ...changes,
  });
  const rows = [row({ speakerNpcId: 'librarian', speakerName: '圖書館員' }), row({ speakerNpcId: 'cat', speakerName: '黑貓' }), row()];
  let scriptReads = 0;
  const db = {
    message: {
      findMany: async () => [...rows].reverse(),
      findFirst: async ({ where }) => rows.find((item) => item.id === where.id) ?? null,
      count: async () => 0,
      create: async ({ data }) => row(data),
      update: async ({ where, data }) => ({ ...rows.find((item) => item.id === where.id), ...data }),
    },
    room: { findFirst: async () => ({ scriptId: 'script', gmId: IDS.gm }) },
    script: { findFirst: async () => {
      scriptReads += 1;
      return { content: content(
        npc({ imagePosition: { x: 50, y: 34 } }), npc({ id: 'cat', name: '黑貓' }), npc({ id: 'broken', name: '壞資料', imagePosition: '34' }),
      ) };
    } },
  };
  const app = express();
  app.use(express.json());
  app.use((_req, res, next) => {
    res.locals.room = { roomId: IDS.room, userId: IDS.gm, isGm: true,
      rules: { gmId: IDS.gm, allowGmToPlayerWhispers: true, allowPlayerToPlayerWhispers: true } };
    next();
  });
  app.use('/messages', messagesRouter(db));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const call = async (path = '', init) => (await fetch(`http://127.0.0.1:${server.address().port}/messages${path}`, init)).json();
  const json = (method, body) => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const list = await call('?channel=main');
    assert.deepEqual(list.map((item) => item.speakerImagePosition), [{ x: 50, y: 34 }, undefined, undefined]);
    assert.equal(scriptReads, 1, '一次讀取只查一次劇本');

    assert.deepEqual((await call('', json('POST', { channel: 'main', body: '你好', speakerNpcId: 'librarian' }))).speakerImagePosition, { x: 50, y: 34 });
    assert.deepEqual((await call(`/${rows[0].id}`, json('PATCH', { body: '改過' }))).speakerImagePosition, { x: 50, y: 34 });

    const speakers = await call('/speakers');
    assert.deepEqual(speakers.map((item) => item.imagePosition), [{ x: 50, y: 34 }, null, null]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('沒有 NPC 發言時不多查劇本', async () => {
  const db = { message: { findMany: async () => [] }, room: { findFirst: async () => assert.fail('不該查房間') } };
  const app = express();
  app.use((_req, res, next) => { res.locals.room = { roomId: IDS.room, userId: IDS.gm, isGm: true, rules: { gmId: IDS.gm } }; next(); });
  app.use('/messages', messagesRouter(db));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/messages?channel=main`)).status, 200);
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

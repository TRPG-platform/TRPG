/* global fetch, Buffer */
// 發言時在場景上顯示立繪（#213，docs/spectra/changes/game-room-chat/specs/room-chat/spec.md）
// 執行：node --import tsx --test server/tests/speaker-portrait.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import express from 'express';
import { io as connect } from 'socket.io-client';
import { errorHandler } from '../src/errors.ts';
import { messagesRouter } from '../src/game-interaction/routes/messages.ts';
import { moveMember } from '../src/game-interaction/scene-state.ts';
import { attachRealtime, publishMessage } from '../src/realtime/socket.ts';
import { UPLOADS_DIR } from '../src/uploads.ts';
import { IDS, fakeSceneDb } from './fake-scene-db.mjs';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const castle = { backgroundAssetId: IDS.castle, caption: '山丘上的古堡' };
const library = { backgroundAssetId: IDS.library, caption: '夜晚的圖書館' };

const message = (changes) => ({
  id: randomUUID(), roomId: IDS.room, senderId: IDS.cheli, channel: 'main', recipientId: null,
  speakerNpcId: null, speakerName: null, body: '我推開門', hasImage: false,
  createdAt: new Date().toISOString(), editedAt: null, deleted: false, ...changes,
});

/** 切裡、斯卓貝瑞和 GM 連上同一個房間；publish 送出通知並回傳每個人收到的事件 */
async function withRoom(work) {
  const db = fakeSceneDb();
  const people = { gm: IDS.gm, cheli: IDS.cheli, strawberry: IDS.strawberry };
  const identities = new Map(Object.entries(people).map(([token, userId]) => [hash(token), userId]));
  db.session = {
    findFirst: async ({ where }) => {
      const userId = identities.get(where.tokenHash);
      return userId ? { userId } : null;
    },
    // 推送時一次查完所有連線（#259）
    findMany: async ({ where }) => where.tokenHash.in
      .filter((tokenHash) => identities.has(tokenHash))
      .map((tokenHash) => ({ tokenHash, userId: identities.get(tokenHash) })),
  };
  const server = createServer();
  const io = attachRealtime(server, db);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const sockets = Object.fromEntries(Object.keys(people).map((token) => [token, connect(
    `http://127.0.0.1:${server.address().port}`,
    { auth: { roomCode: 'A7F3K9' }, extraHeaders: { cookie: `sid=${token}` }, reconnection: false, forceNew: true },
  )]));
  try {
    await Promise.all(Object.values(sockets).map((socket) => once(socket, 'connect')));
    await work({
      db,
      async publish(type, item) {
        const received = Object.entries(sockets).map(async ([token, socket]) => [token, (await once(socket, 'room.event'))[0]]);
        await publishMessage(io, db, type, item);
        return Object.fromEntries(await Promise.all(received));
      },
    });
  } finally {
    for (const socket of Object.values(sockets)) socket.disconnect();
    await new Promise((resolve) => io.close(resolve));
  }
}

const seen = (events) => Object.fromEntries(Object.entries(events).map(([token, event]) => [token, event.isSameScene]));

test('玩家發言：只有同場景的人要顯示立繪，聊天內容照常送給所有人', () => withRoom(async ({ db, publish }) => {
  assert.deepEqual(seen(await publish('message.created', message())), { gm: true, cheli: true, strawberry: true });

  await moveMember(db, IDS.room, IDS.cheli, castle);
  const events = await publish('message.created', message({ body: '這裡有人' }));
  assert.deepEqual(seen(events), { gm: false, cheli: true, strawberry: false });
  assert.equal(events.strawberry.payload.body, '這裡有人');
}));

test('NPC 發言：以 GM 當下正在看的場景為準', () => withRoom(async ({ db, publish }) => {
  const npc = () => message({ senderId: IDS.gm, speakerNpcId: 'npc-1', speakerName: '圖書館員' });
  await moveMember(db, IDS.room, IDS.cheli, castle);
  assert.deepEqual(seen(await publish('message.created', npc())), { gm: true, cheli: false, strawberry: true });

  await moveMember(db, IDS.room, IDS.gm, castle);
  assert.deepEqual(seen(await publish('message.created', npc())), { gm: true, cheli: true, strawberry: false });

  await moveMember(db, IDS.room, IDS.gm, library);
  assert.deepEqual(seen(await publish('message.created', npc())), { gm: true, cheli: false, strawberry: true });
}));

test('通知不透露發言者在哪個場景', () => withRoom(async ({ db, publish }) => {
  await moveMember(db, IDS.room, IDS.cheli, castle);
  const { strawberry } = await publish('message.created', message());
  assert.deepEqual(Object.keys(strawberry).sort(), ['isSameScene', 'payload', 'type', 'version']);
  assert.doesNotMatch(JSON.stringify(strawberry), new RegExp(`${IDS.castle}|${castle.caption}`));
}));

test('場外、編輯、刪除的通知不帶場景資訊', () => withRoom(async ({ publish }) => {
  for (const [type, item] of [
    ['message.created', message({ channel: 'ooc' })],
    ['message.created', message({ senderId: IDS.gm, channel: 'clue' })],
    ['message.updated', message()],
    ['message.deleted', message({ deleted: true })],
  ]) {
    for (const event of Object.values(await publish(type, item))) assert.equal('isSameScene' in event, false);
  }
}));

test('讀不到場景時不顯示立繪，訊息照常送達', () => withRoom(async ({ db, publish }) => {
  db.roomMemberScene.findUnique = async () => { throw new Error('資料庫暫時無法使用'); };
  db.roomMemberScene.findMany = async () => { throw new Error('資料庫暫時無法使用'); };
  const events = await publish('message.created', message());
  assert.deepEqual(seen(events), { gm: false, cheli: false, strawberry: false });
  assert.equal(events.strawberry.payload.body, '我推開門');
}));

test('NPC 發言圖片：看得到訊息的人才讀得到，還沒發言的 NPC 讀不到', async () => {
  // 每次用新的 GM，圖片存在自己的資料夾，測完整個刪掉
  const gmId = randomUUID();
  const directory = join(UPLOADS_DIR, 'script-images', hash(gmId));
  const filename = `${randomUUID()}.png`;
  const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2uoAAAAASUVORK5CYII=', 'base64');
  const row = (changes) => ({
    ...message({ senderId: gmId, speakerNpcId: 'librarian', speakerName: '圖書館員' }),
    createdAt: new Date(), editedAt: null, deletedAt: null, imageId: null, imageMimeType: null, ...changes,
  });
  const spoken = row();
  const rows = {
    spoken,
    player: row({ senderId: IDS.cheli, speakerNpcId: null, speakerName: null }),
    deleted: row({ deletedAt: new Date() }),
    noImage: row({ speakerNpcId: 'cat' }),
    removedNpc: row({ speakerNpcId: 'gone' }),
    external: row({ speakerNpcId: 'ferryman' }),
    badPath: row({ speakerNpcId: 'bad-path' }),
    otherRoom: row({ roomId: randomUUID() }),
    whisper: row({ channel: 'whisper', recipientId: IDS.strawberry }),
  };
  const db = {
    message: { findFirst: async ({ where }) => Object.values(rows).find((item) => item.id === where.id && item.roomId === where.roomId) ?? null },
    room: { findFirst: async () => ({ scriptId: 'script', gmId }) },
    script: { findFirst: async ({ where }) => where.ownerId === gmId ? { content: { npcs: [
      { id: 'librarian', name: '圖書館員', imageUrl: `/api/v1/scripts/images/${filename}` },
      { id: 'cat', name: '黑貓' },
      { id: 'ferryman', name: '船夫', imageUrl: 'https://example.com/ferryman.png' },
      { id: 'bad-path', name: '路徑', imageUrl: '/api/v1/scripts/images/../../secret.png' },
      { id: 'silent', name: '還沒登場', imageUrl: `/api/v1/scripts/images/${filename}` },
    ] } } : null },
  };
  const app = express();
  app.use((_req, res, next) => {
    res.locals.room = { roomId: IDS.room, userId: IDS.cheli, isGm: false,
      rules: { gmId, allowGmToPlayerWhispers: true, allowPlayerToPlayerWhispers: true } };
    next();
  });
  app.use('/messages', messagesRouter(db));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const read = (id) => fetch(`http://127.0.0.1:${server.address().port}/messages/${id}/speaker-image`, { redirect: 'manual' });
  try {
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, filename), bytes);

    const response = await read(spoken.id);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/png');
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);

    const external = await read(rows.external.id);
    assert.equal(external.status, 302);
    assert.equal(external.headers.get('location'), 'https://example.com/ferryman.png');

    for (const name of ['player', 'deleted', 'noImage', 'removedNpc', 'badPath', 'otherRoom', 'whisper']) {
      assert.equal((await read(rows[name].id)).status, 404, name);
    }
    assert.equal((await read('silent')).status, 404);

    await rm(join(directory, filename));
    assert.equal((await read(spoken.id)).status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
});

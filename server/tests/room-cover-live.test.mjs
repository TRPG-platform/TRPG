/* global process, fetch */
// 近期開團的封面與玩法（劇本封面、劇本類型）的資料庫整合測試。
// 只對本機測試資料庫 takoyaki_integration_test 執行。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { URL, fileURLToPath } from 'node:url';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Buffer } from 'node:buffer';
import { db } from '../dist/db.js';

const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, '127.0.0.1');
assert.equal(database.pathname, '/takoyaki_integration_test');
const origin = process.env.ROOM_TEST_ORIGIN;
assert.equal(origin, 'http://127.0.0.1:5391');

after(async () => {
  await db.$disconnect();
});

const get = (path, actor) =>
  fetch(origin + path, { headers: actor ? { 'x-dev-user-id': actor } : {} });

test('近期開團：玩法是劇本類型，封面走房間網址，只有公開等待中或成員看得到', async () => {
  const gm = randomUUID();
  const outsider = randomUUID();
  const fixture = JSON.parse(
    await readFile(new URL('../../tests/fixtures/seventh-passenger.json', import.meta.url), 'utf8'),
  );
  // 假裝 GM 上傳過一張封面
  const filename = `${randomUUID()}.png`;
  const directory = join(
    fileURLToPath(new URL('../uploads/script-images/', import.meta.url)),
    createHash('sha256').update(gm).digest('hex'),
  );
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, filename), png);

  const script = await db.script.create({
    data: {
      ...fixture, id: randomUUID(), ownerId: gm, category: '冒險劇本',
      coverUrl: `/api/v1/scripts/images/${filename}`,
    },
  });
  const suffix = randomUUID().replace(/-/g, '').slice(0, 5).toUpperCase();
  const makeRoom = (prefix, extra) =>
    db.room.create({
      data: {
        roomCode: `${prefix}${suffix}`, gmId: gm, scriptId: script.id, ruleSystem: 'CoC 7e',
        maxPlayers: 4, settings: {}, scheduledAt: new Date(Date.now() + 86400000), ...extra,
      },
    });
  const publicRoom = await makeRoom('C', { isPublic: true });
  const privateRoom = await makeRoom('V', { isPublic: false });
  await db.roomMember.createMany({
    data: [
      { roomId: publicRoom.id, userId: gm },
      { roomId: privateRoom.id, userId: gm },
    ],
  });

  try {
    const list = await (await get('/api/v1/rooms/recruiting', outsider)).json();
    const card = list.find((item) => item.roomCode === publicRoom.roomCode);
    assert.ok(card);
    assert.equal(card.playStyle, '冒險劇本');
    assert.equal(card.coverUrl, `/api/v1/rooms/${publicRoom.roomCode}/cover?v=${filename}`);
    assert.equal('scriptCoverUrl' in card, false);

    // 不是成員也看得到公開等待中房間的封面
    const cover = await get(card.coverUrl, outsider);
    assert.equal(cover.status, 200);
    assert.equal(cover.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await cover.arrayBuffer()), png);
    // 沒登入不行
    assert.equal((await get(card.coverUrl)).status, 401);
    // 私人房間：非成員 404，成員可以
    assert.equal((await get(`/api/v1/rooms/${privateRoom.roomCode}/cover`, outsider)).status, 404);
    assert.equal((await get(`/api/v1/rooms/${privateRoom.roomCode}/cover`, gm)).status, 200);

    // 房間大廳的劇本封面也改走房間網址
    const state = await (await get(`/api/v1/rooms/${privateRoom.roomCode}/state`, gm)).json();
    assert.equal(state.script.coverUrl, `/api/v1/rooms/${privateRoom.roomCode}/cover?v=${filename}`);
    assert.equal(state.script.category, '冒險劇本');
  } finally {
    await db.roomMember.deleteMany({ where: { roomId: { in: [publicRoom.id, privateRoom.id] } } });
    await db.room.deleteMany({ where: { id: { in: [publicRoom.id, privateRoom.id] } } });
    await db.script.deleteMany({ where: { id: script.id } });
    await rm(directory, { recursive: true, force: true });
  }
});

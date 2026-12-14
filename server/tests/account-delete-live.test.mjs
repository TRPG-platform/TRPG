/* global process, fetch */
// 刪除帳號（DELETE /api/v1/auth/me）的資料庫整合測試。
// 只對本機測試資料庫 takoyaki_integration_test 執行（run-local-integration.ps1 會啟動測試伺服器）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { URL } from 'node:url';
import { readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { db } from '../dist/db.js';

const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, '127.0.0.1');
assert.equal(database.pathname, '/takoyaki_integration_test');
const origin = process.env.ROOM_TEST_ORIGIN;
assert.equal(origin, 'http://127.0.0.1:5391');

after(async () => {
  await db.$disconnect();
});

async function send(path, { cookie, method = 'GET', body } = {}) {
  return fetch(origin + path, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

test('刪除帳號：角色卡與劇本軟刪除、GM 房間結束、玩家房間移出、訊息保留、無法再登入', async () => {
  const suffix = randomUUID().slice(0, 8);
  const password = 'TestPassword123';
  const passwordHash = await bcrypt.hash(password, 10);
  const fixture = JSON.parse(
    await readFile(new URL('../../tests/fixtures/seventh-passenger.json', import.meta.url), 'utf8'),
  );

  const makeUser = (label) =>
    db.user.create({
      data: { email: `delete-${suffix}-${label}@example.test`, displayName: `刪除${label}`, passwordHash },
    });
  const target = await makeUser('target'); // 要刪除的人
  const other = await makeUser('other'); // 另一位 GM
  const player = await makeUser('player'); // 目標房間裡的另一位玩家

  async function login(user) {
    const response = await send('/api/v1/auth/login', {
      method: 'POST',
      body: { email: user.email, password },
    });
    assert.equal(response.status, 200);
    const cookie = response.headers.get('set-cookie')?.split(';')[0];
    assert.ok(cookie?.startsWith('sid='));
    return cookie;
  }

  // 目標的劇本、角色卡
  const targetScript = await db.script.create({ data: { ...fixture, id: randomUUID(), ownerId: target.id } });
  const targetCharacter = await db.character.create({
    data: { ownerId: target.id, name: '將被刪除', ruleSystem: 'CoC 7e', ruleData: {} },
  });
  const otherScript = await db.script.create({ data: { ...fixture, id: randomUUID(), ownerId: other.id } });

  const code = (prefix) => `${prefix}${suffix.slice(0, 6 - prefix.length).toUpperCase()}`.replace(/[^A-Z0-9]/g, '0');
  const room = (roomCode, gmId, scriptId, status) =>
    db.room.create({
      data: { roomCode, gmId, scriptId, ruleSystem: 'CoC 7e', maxPlayers: 4, status, settings: {} },
    });
  // ① 目標擔任 GM、等待中 → 結束
  const gmRoom = await room(code('G'), target.id, targetScript.id, 'waiting');
  // ② 目標以玩家加入、跑團中 → 移出
  const playRoom = await room(code('P'), other.id, otherScript.id, 'playing');
  // ③ 目標以玩家加入、已結束 → 不動（留紀錄）
  const endedRoom = await room(code('E'), other.id, otherScript.id, 'ended');
  await db.roomMember.createMany({
    data: [
      { roomId: gmRoom.id, userId: target.id },
      { roomId: gmRoom.id, userId: player.id },
      { roomId: playRoom.id, userId: other.id },
      { roomId: playRoom.id, userId: target.id, characterId: targetCharacter.id },
      { roomId: playRoom.id, userId: player.id },
      { roomId: endedRoom.id, userId: other.id },
      { roomId: endedRoom.id, userId: target.id },
    ],
  });
  const message = await db.message.create({
    data: { roomId: playRoom.id, senderId: target.id, channel: 'main', body: '我先走了' },
  });

  try {
    const cookie = await login(target);
    const secondDevice = await login(target);

    // 刪除前：彈窗列出受影響的房間
    const roomsResponse = await send('/api/v1/auth/me/rooms', { cookie });
    assert.equal(roomsResponse.status, 200);
    const rooms = await roomsResponse.json();
    assert.deepEqual(
      rooms.map((item) => [item.id, item.role]).sort(),
      [
        [gmRoom.roomCode, 'gm'],
        [playRoom.roomCode, 'pl'],
      ].sort(),
    );

    // 沒登入不能刪
    assert.equal((await send('/api/v1/auth/me', { method: 'DELETE' })).status, 401);

    const deleted = await send('/api/v1/auth/me', { cookie, method: 'DELETE' });
    assert.equal(deleted.status, 204);
    assert.match(deleted.headers.get('set-cookie') ?? '', /^sid=;/);

    // 帳號軟刪除、頭像清掉；所有裝置登出
    const user = await db.user.findUnique({ where: { id: target.id } });
    assert.ok(user?.deletedAt);
    assert.equal(user.avatarUrl, null);
    assert.equal(await db.session.count({ where: { userId: target.id } }), 0);
    assert.equal((await send('/api/v1/auth/me', { cookie })).status, 401);
    assert.equal((await send('/api/v1/auth/me', { cookie: secondDevice })).status, 401);

    // 再刪一次：已經不是登入狀態
    assert.equal((await send('/api/v1/auth/me', { cookie, method: 'DELETE' })).status, 401);

    // 無法再登入
    const relogin = await send('/api/v1/auth/login', {
      method: 'POST',
      body: { email: target.email, password },
    });
    assert.equal(relogin.status, 401);

    // 角色卡、劇本軟刪除；別人的劇本不受影響
    assert.ok((await db.character.findUnique({ where: { id: targetCharacter.id } }))?.deletedAt);
    assert.ok((await db.script.findUnique({ where: { id: targetScript.id } }))?.deletedAt);
    assert.equal((await db.script.findUnique({ where: { id: otherScript.id } }))?.deletedAt, null);

    // GM 房間結束；玩家房間移出；已結束的房間不動
    const afterGm = await db.room.findUnique({ where: { id: gmRoom.id } });
    assert.equal(afterGm?.status, 'ended');
    assert.equal(afterGm?.version, gmRoom.version + 1);
    const afterPlay = await db.room.findUnique({ where: { id: playRoom.id } });
    assert.equal(afterPlay?.status, 'playing');
    assert.equal(afterPlay?.version, playRoom.version + 1);
    const members = async (roomId) =>
      (await db.roomMember.findMany({ where: { roomId }, select: { userId: true } }))
        .map((item) => item.userId)
        .sort();
    assert.deepEqual(await members(playRoom.id), [other.id, player.id].sort());
    assert.deepEqual(await members(endedRoom.id), [other.id, target.id].sort());
    assert.equal((await db.room.findUnique({ where: { id: endedRoom.id } }))?.version, endedRoom.version);

    // 聊天訊息保留
    const kept = await db.message.findUnique({ where: { id: message.id } });
    assert.equal(kept?.body, '我先走了');
    assert.equal(kept?.deletedAt, null);
  } finally {
    await db.message.deleteMany({ where: { id: message.id } });
    await db.roomMember.deleteMany({ where: { roomId: { in: [gmRoom.id, playRoom.id, endedRoom.id] } } });
    await db.room.deleteMany({ where: { id: { in: [gmRoom.id, playRoom.id, endedRoom.id] } } });
    await db.character.deleteMany({ where: { id: targetCharacter.id } });
    await db.script.deleteMany({ where: { id: { in: [targetScript.id, otherScript.id] } } });
    await db.session.deleteMany({ where: { userId: { in: [target.id, other.id, player.id] } } });
    await db.loginAttempt.deleteMany({ where: { email: { contains: `delete-${suffix}` } } });
    await db.user.deleteMany({ where: { id: { in: [target.id, other.id, player.id] } } });
  }
});

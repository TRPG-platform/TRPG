/* global process, fetch */
// 管理後台（#256）的資料庫整合測試：停權、解除停權、下架、操作紀錄、30 天篩選。
// 只對本機測試資料庫 takoyaki_integration_test 執行（run-local-integration.ps1 會啟動測試伺服器）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { URL } from 'node:url';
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

const password = 'TestPassword123';
const passwordHash = await bcrypt.hash(password, 10);
const suffix = randomUUID().slice(0, 8);
let counter = 0;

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

const makeUser = (label, data = {}) =>
  db.user.create({
    data: {
      email: `admin-${suffix}-${label}@example.test`,
      displayName: `${label.slice(0, 10)}${suffix}`, // 每次執行都不一樣，列表才找得到這次建的資料
      passwordHash,
      ...data,
    },
  });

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

function roomCode() {
  counter += 1;
  return `${suffix.slice(0, 4)}${String(counter).padStart(2, '0')}`.toUpperCase().replace(/[^A-Z0-9]/g, '0');
}

const makeRoom = (gmId, data = {}) =>
  db.room.create({
    data: {
      roomCode: roomCode(),
      gmId,
      scriptId: 'no-script',
      ruleSystem: 'CoC 7e',
      maxPlayers: 4,
      status: 'waiting',
      settings: {},
      ...data,
    },
  });

const admin = await makeUser('admin', { role: 'admin' });
const otherAdmin = await makeUser('other-admin', { role: 'admin' });
const adminCookie = await login(admin);

test('一般使用者、未登入不能呼叫管理 API', async () => {
  const user = await makeUser('normal');
  const cookie = await login(user);
  assert.equal((await send('/api/v1/admin/users')).status, 401);
  assert.equal((await send('/api/v1/admin/users', { cookie })).status, 403);
  assert.equal((await send('/api/v1/admin/users', { cookie: adminCookie })).status, 200);

  // /me 只回 isAdmin
  const me = await (await send('/api/v1/auth/me', { cookie: adminCookie })).json();
  assert.equal(me.isAdmin, true);
  assert.equal(me.role, undefined);
  assert.equal((await (await send('/api/v1/auth/me', { cookie })).json()).isAdmin, false);
});

test('搜尋使用者：不分大小寫、不列已刪除帳號、最後活動取最新的登入', async () => {
  const active = await makeUser('search-active') // 信箱一律小寫；用大寫搜尋;
  await makeUser('search-deleted', { deletedAt: new Date() });
  const cookie = await login(active);
  await send('/api/v1/auth/me', { cookie }); // 更新 last_seen_at
  await makeUser('search-never');

  const response = await send(`/api/v1/admin/users?q=${encodeURIComponent(`ADMIN-${suffix}-SEARCH`)}`, {
    cookie: adminCookie,
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.pageSize, 20);
  assert.equal(body.total, 2);
  const emails = body.items.map((item) => item.email);
  assert.deepEqual(emails, [`admin-${suffix}-search-never@example.test`, active.email]); // 新註冊的在前
  assert.equal(body.items[0].lastActiveAt, null);
  assert.ok(body.items[1].lastActiveAt);

  assert.equal((await send('/api/v1/admin/users?page=0', { cookie: adminCookie })).status, 400);
});

test('停權：所有裝置登出、密碼登入被擋；解除後可以再登入；每次都寫入操作紀錄', async () => {
  const target = await makeUser('target');
  const first = await login(target);
  const second = await login(target);
  const path = `/api/v1/admin/users/${target.id}`;

  // 原因空白：400，什麼都沒變
  let response = await send(`${path}/suspend`, { cookie: adminCookie, method: 'POST', body: { reason: '   ' } });
  assert.equal(response.status, 400);
  assert.ok((await response.json()).error.fields.reason);
  assert.equal((await db.user.findUnique({ where: { id: target.id } })).suspendedAt, null);

  response = await send(`${path}/suspend`, { cookie: adminCookie, method: 'POST', body: { reason: ' 洗版 ' } });
  assert.equal(response.status, 204);
  assert.equal((await send('/api/v1/auth/me', { cookie: first })).status, 401);
  assert.equal((await send('/api/v1/rooms/mine', { cookie: second })).status, 401);
  assert.equal(await db.session.count({ where: { userId: target.id } }), 0);

  // 密碼錯：照舊是帳號或密碼錯誤（不透露停權）；密碼對：此帳號已被停權
  response = await send('/api/v1/auth/login', { method: 'POST', body: { email: target.email, password: 'Wrong123' } });
  assert.equal(response.status, 401);
  response = await send('/api/v1/auth/login', { method: 'POST', body: { email: target.email, password } });
  assert.equal(response.status, 403);
  assert.deepEqual((await response.json()).error, { code: 'account-suspended', message: '此帳號已被停權' });
  assert.equal(await db.session.count({ where: { userId: target.id } }), 0);

  // 已停權再停權 409
  response = await send(`${path}/suspend`, { cookie: adminCookie, method: 'POST', body: { reason: '再一次' } });
  assert.equal(response.status, 409);

  const listed = await (await send(`/api/v1/admin/users?q=${encodeURIComponent(target.email)}`, { cookie: adminCookie })).json();
  assert.ok(listed.items[0].suspendedAt);

  response = await send(`${path}/unsuspend`, { cookie: adminCookie, method: 'POST', body: { reason: '誤會' } });
  assert.equal(response.status, 204);
  await login(target);
  response = await send(`${path}/unsuspend`, { cookie: adminCookie, method: 'POST', body: { reason: '誤會' } });
  assert.equal(response.status, 409);

  const logs = await db.adminLog.findMany({ where: { targetId: target.id }, orderBy: { id: 'asc' } });
  assert.deepEqual(
    logs.map((log) => [log.adminId, log.action, log.targetLabel, log.reason]),
    [
      [admin.id, 'suspend_user', target.email, '洗版'],
      [admin.id, 'unsuspend_user', target.email, '誤會'],
    ],
  );
});

test('不能停權自己、其他管理員；找不到的人 404', async () => {
  const body = { reason: '測試' };
  let response = await send(`/api/v1/admin/users/${admin.id}/suspend`, { cookie: adminCookie, method: 'POST', body });
  assert.equal(response.status, 409);
  response = await send(`/api/v1/admin/users/${otherAdmin.id}/suspend`, { cookie: adminCookie, method: 'POST', body });
  assert.equal(response.status, 409);
  assert.equal((await db.user.findUnique({ where: { id: otherAdmin.id } })).suspendedAt, null);
  response = await send(`/api/v1/admin/users/${randomUUID()}/suspend`, { cookie: adminCookie, method: 'POST', body });
  assert.equal(response.status, 404);
  response = await send('/api/v1/admin/users/not-a-uuid/suspend', { cookie: adminCookie, method: 'POST', body });
  assert.equal(response.status, 404);
});

test('管理員身分拿掉後下一次請求就是 403', async () => {
  const temporary = await makeUser('temporary-admin', { role: 'admin' });
  const cookie = await login(temporary);
  assert.equal((await send('/api/v1/admin/logs', { cookie })).status, 200);
  await db.user.update({ where: { id: temporary.id }, data: { role: 'user' } });
  assert.equal((await send('/api/v1/admin/logs', { cookie })).status, 403);
});

test('房間列表：只看超過 30 天沒有活動，最舊的在前', async () => {
  const gm = await makeUser('list-gm');
  const now = Date.now();
  const daysAgo = (days) => new Date(now - days * 24 * 60 * 60 * 1000);
  const old = await makeRoom(gm.id, { createdAt: daysAgo(45) });
  const older = await makeRoom(gm.id, { createdAt: daysAgo(60) });
  const revived = await makeRoom(gm.id, { createdAt: daysAgo(60), status: 'playing' });
  await db.message.create({ data: { roomId: revived.id, senderId: gm.id, channel: 'main', body: '還在玩', createdAt: daysAgo(2) } });
  const fresh = await makeRoom(gm.id, { createdAt: daysAgo(29) });
  await makeRoom(gm.id, { createdAt: daysAgo(90), status: 'ended' });

  const codes = async (query) => {
    const items = [];
    for (let page = 1; ; page += 1) {
      const response = await send(`/api/v1/admin/rooms?${query}page=${page}`, { cookie: adminCookie });
      assert.equal(response.status, 200);
      const body = await response.json();
      items.push(...body.items);
      if (page * body.pageSize >= body.total) break;
    }
    return items.filter((item) => item.gmDisplayName === gm.displayName).map((item) => item.roomCode);
  };
  assert.deepEqual(await codes('inactive=30&'), [older.roomCode, old.roomCode]);
  assert.deepEqual(await codes(''), [older.roomCode, old.roomCode, fresh.roomCode, revived.roomCode]);
  assert.equal((await send('/api/v1/admin/rooms?inactive=7', { cookie: adminCookie })).status, 400);
});

test('下架：房間結束、角色不再使用中、GM 和玩家看到不同訊息；已結束的房間 409', async () => {
  const gm = await makeUser('hide-gm');
  const player = await makeUser('hide-player');
  const outsider = await makeUser('hide-outsider');
  const character = await db.character.create({
    data: { ownerId: player.id, name: '被困住的角色', ruleSystem: 'CoC 7e', ruleData: {} },
  });
  const room = await makeRoom(gm.id);
  await db.roomMember.createMany({
    data: [
      { roomId: room.id, userId: gm.id },
      { roomId: room.id, userId: player.id, characterId: character.id },
    ],
  });
  const gmCookie = await login(gm);
  const playerCookie = await login(player);
  const outsiderCookie = await login(outsider);
  const characterPath = `/api/v1/characters/${character.id}`;
  assert.equal((await (await send(characterPath, { cookie: playerCookie })).json()).inUseRoomCode, room.roomCode);

  let response = await send(`/api/v1/admin/rooms/${room.roomCode}/hide`, {
    cookie: adminCookie,
    method: 'POST',
    body: { reason: '超過 30 天沒有活動' },
  });
  assert.equal(response.status, 204);

  const saved = await db.room.findUnique({ where: { id: room.id } });
  assert.equal(saved.status, 'ended');
  assert.ok(saved.hiddenAt);
  assert.equal(saved.hiddenReason, '超過 30 天沒有活動');
  assert.equal((await (await send(characterPath, { cookie: playerCookie })).json()).inUseRoomCode, null);
  const mine = await (await send('/api/v1/rooms/mine', { cookie: playerCookie })).json();
  assert.ok(!JSON.stringify(mine).includes(room.roomCode));

  const join = async (cookie) => {
    const result = await send(`/api/v1/rooms/${room.roomCode}/join`, { cookie, method: 'POST' });
    assert.equal(result.status, 409);
    return (await result.json()).error;
  };
  assert.deepEqual(await join(gmCookie), { code: 'room-hidden', message: '這個房間已被管理員下架：超過 30 天沒有活動' });
  assert.deepEqual(await join(playerCookie), { code: 'room-hidden', message: '這個房間已被管理員下架' });
  assert.deepEqual(await join(outsiderCookie), { code: 'room-hidden', message: '這個房間已被管理員下架' });

  const gmState = await (await send(`/api/v1/rooms/${room.roomCode}/state`, { cookie: gmCookie })).json();
  assert.ok(gmState.room.hiddenAt);
  assert.equal(gmState.room.hiddenReason, '超過 30 天沒有活動');
  const playerState = await (await send(`/api/v1/rooms/${room.roomCode}/state`, { cookie: playerCookie })).json();
  assert.ok(playerState.room.hiddenAt);
  assert.equal('hiddenReason' in playerState.room, false);

  // 已下架、已結束都不能再下架
  response = await send(`/api/v1/admin/rooms/${room.roomCode}/hide`, { cookie: adminCookie, method: 'POST', body: { reason: '再一次' } });
  assert.equal(response.status, 409);
  const ended = await makeRoom(gm.id, { status: 'ended' });
  response = await send(`/api/v1/admin/rooms/${ended.roomCode}/hide`, { cookie: adminCookie, method: 'POST', body: { reason: '測試' } });
  assert.equal(response.status, 409);
  assert.equal((await db.room.findUnique({ where: { id: ended.id } })).hiddenAt, null);
  response = await send('/api/v1/admin/rooms/ZZZZZZ/hide', { cookie: adminCookie, method: 'POST', body: { reason: '測試' } });
  assert.equal(response.status, 404);
});

test('操作紀錄：新到舊，帳號刪除後仍顯示當時的 Email', async () => {
  const target = await makeUser('log-target');
  const response = await send(`/api/v1/admin/users/${target.id}/suspend`, {
    cookie: adminCookie,
    method: 'POST',
    body: { reason: '紀錄測試' },
  });
  assert.equal(response.status, 204);
  await db.user.update({ where: { id: target.id }, data: { deletedAt: new Date(), email: `deleted-${target.id}@example.test` } });

  const body = await (await send('/api/v1/admin/logs', { cookie: adminCookie })).json();
  const [latest] = body.items;
  assert.equal(latest.adminDisplayName, admin.displayName);
  assert.equal(latest.action, 'suspend_user');
  assert.equal(latest.targetLabel, target.email);
  assert.equal(latest.reason, '紀錄測試');
  assert.equal(typeof latest.id, 'string');
  const times = body.items.map((item) => item.createdAt);
  assert.deepEqual(times, [...times].sort().reverse());
});

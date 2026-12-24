/* global fetch, process */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { URL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { db } from '../dist/db.js';

// 僅對已啟用本機測試身分的開發伺服器執行；建立標記為測試的房間，結束後解散。
const origin = process.env.ROOM_TEST_ORIGIN || 'http://127.0.0.1:3001';
const gm = randomUUID(), pl = randomUUID(), other = randomUUID();
const scriptIds = [randomUUID(), randomUUID(), randomUUID()];
const characterIds = [randomUUID(), randomUUID(), randomUUID()];
before(async () => {
  const database = new URL(process.env.DATABASE_URL);
  assert.equal(database.hostname, '127.0.0.1');
  assert.equal(database.pathname, '/takoyaki_integration_test');
  const fixture = JSON.parse(await readFile(new URL('../../tests/fixtures/seventh-passenger.json', import.meta.url), 'utf8'));
  for (const id of scriptIds) await db.script.create({ data: { ...fixture, id, ownerId: gm } });
  for (const [index, id] of characterIds.entries()) await db.character.create({ data: {
    id, ownerId: pl, name: ['林晏', '周大川', '許心柔'][index], ruleSystem: 'CoC 7e', ruleData: {},
  } });
});
after(async () => { await db.$disconnect(); });
async function call(method, path, actor, body) {
  const response = await fetch(`${origin}/api/v1/rooms${path}`, {
    method,
    headers: { ...(actor ? { 'x-dev-user-id': actor } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  return { status: response.status, body: result };
}
const expectStatus = (response, status) => assert.equal(response.status, status, JSON.stringify(response.body));

test('PostgreSQL 房間 API：建立、權限、設定、成員、開始與解散', async () => {
  const created = await call('POST', '', gm, { scriptId: scriptIds[0], ruleSystem: 'CoC 7e', maxPlayers: 1, isPublic: true,
    scheduledAt: new Date(Date.now() + 86400000).toISOString() });
  expectStatus(created, 201);
  const code = created.body.roomCode;
  assert.match(code, /^[A-Z0-9]{6}$/);
  const room = `/${code}`;
  let disbanded = false;
  try {
    const state = () => call('GET', `${room}/state`, gm);
    let s = await state(); expectStatus(s, 200);
    assert.equal(s.body.room.status, 'waiting');
    assert.equal(s.body.members.length, 1);
    const initialVersion = s.body.version;
    expectStatus(await call('GET', `${room}/state`, other), 403);
    expectStatus(await call('POST', `${room}/start`, gm), 409);
    expectStatus(await call('PATCH', `${room}/settings`, other, { settings: { enableEffects: false } }), 403);
    s = await state(); assert.equal(s.body.version, initialVersion);
    expectStatus(await call('PATCH', `${room}/settings`, gm, { settings: { enableEffects: false, allowPlayerToPlayerWhispers: false } }), 200);
    expectStatus(await call('PATCH', `${room}/announcement`, gm, { body: '自動測試公告' }), 200);
    expectStatus(await call('PATCH', `${room}/announcement`, pl, { body: '未授權' }), 403);
    expectStatus(await call('PATCH', `${room}/guide`, gm, { body: '自動測試團務須知' }), 200);
    expectStatus(await call('PATCH', `${room}/script`, gm, { scriptId: scriptIds[1] }), 200);
    s = await state();
    assert.equal(s.body.room.settings.enableEffects, false);
    assert.equal(s.body.room.announcement, '自動測試公告');
    assert.equal(s.body.room.guide, '自動測試團務須知');
    expectStatus(await call('PATCH', `${room}/announcement`, gm, { body: null }), 200);
    s = await state(); assert.equal(s.body.room.announcement, null);
    const list = await call('GET', '/recruiting', null); expectStatus(list, 200);
    assert.ok(list.body.some((item) => item.roomCode === code));
    const waitingMine = await call('GET', '/mine', gm); expectStatus(waitingMine, 200);
    assert.equal(waitingMine.body.find((item) => item.roomCode === code)?.status, 'waiting');
    expectStatus(await call('POST', `${room}/join`, pl), 200);
    const rejoin = await call('POST', `${room}/join`, pl); expectStatus(rejoin, 200); assert.equal(rejoin.body.alreadyMember, true);
    expectStatus(await call('POST', `${room}/join`, other), 409);
    expectStatus(await call('PATCH', `${room}/ready`, pl, { isReady: true }), 409);
    expectStatus(await call('PATCH', `${room}/character`, pl, { characterId: characterIds[0] }), 200);
    expectStatus(await call('PATCH', `${room}/ready`, pl, { isReady: true }), 200);
    expectStatus(await call('PATCH', `${room}/script`, gm, { scriptId: scriptIds[2] }), 409);
    // 已準備時不能換角色，要先取消準備（room-lobby「Ready state」）
    const locked = await call('PATCH', `${room}/character`, pl, { characterId: characterIds[1] });
    expectStatus(locked, 409); assert.equal(locked.body.error.code, 'ready-locked');
    s = await state(); assert.equal(s.body.members.find((m) => m.userId === pl).isReady, true);
    assert.equal(s.body.members.find((m) => m.userId === pl).characterId, characterIds[0]);
    expectStatus(await call('PATCH', `${room}/ready`, pl, { isReady: false }), 200);
    expectStatus(await call('PATCH', `${room}/character`, pl, { characterId: characterIds[1] }), 200);
    s = await state(); assert.equal(s.body.members.find((m) => m.userId === pl).isReady, false);
    expectStatus(await call('POST', `${room}/leave`, pl), 200);
    expectStatus(await call('POST', `${room}/join`, pl), 200);
    // GM 踢除玩家後，玩家可以用房號再加入
    expectStatus(await call('DELETE', `${room}/members/${pl}`, pl), 403);
    expectStatus(await call('DELETE', `${room}/members/${pl}`, gm), 200);
    expectStatus(await call('GET', `${room}/state`, pl), 403);
    expectStatus(await call('POST', `${room}/join`, pl), 200);
    expectStatus(await call('PATCH', `${room}/character`, pl, { characterId: characterIds[2] }), 200);
    expectStatus(await call('PATCH', `${room}/ready`, pl, { isReady: true }), 200);
    expectStatus(await call('POST', `${room}/start`, pl), 403);
    expectStatus(await call('POST', `${room}/start`, gm), 200);
    expectStatus(await call('POST', `${room}/join`, other), 409);
    expectStatus(await call('PATCH', `${room}/settings`, gm, { settings: { disallowExistingCharacters: true } }), 409);
    expectStatus(await call('PATCH', `${room}/settings`, gm, { settings: { enableEffects: true } }), 200);
    s = await state(); assert.equal(s.body.room.status, 'playing');
    // 劇本遊玩狀態：開始跑團＝進行中，GM 結束跑團＝已完成（room-lobby「Leave the game room」）
    const scriptStatus = async () => (await db.script.findUnique({ where: { id: scriptIds[1] }, select: { status: true } }))?.status;
    assert.equal(await scriptStatus(), 'in_progress');
    // 首頁近期開團：跑團中的房間，GM 和玩家都看得到並能回去，其他人看不到
    const mine = async (actor) => { const r = await call('GET', '/mine?sort=created', actor); expectStatus(r, 200); return r.body.find((item) => item.roomCode === code); };
    assert.equal((await mine(gm))?.role, 'gm');
    assert.equal((await mine(pl))?.role, 'pl');
    assert.equal(await mine(other), undefined);
    // 玩家中途退出：離開成員、不能再加入，房間繼續；角色解除使用中
    expectStatus(await call('POST', `${room}/leave`, gm), 403);
    expectStatus(await call('POST', `${room}/leave`, pl), 200);
    assert.equal(await mine(pl), undefined);
    assert.equal((await mine(gm))?.status, 'playing');
    expectStatus(await call('POST', `${room}/join`, pl), 409);
    expectStatus(await call('POST', `${room}/disband`, gm), 200); disbanded = true;
    assert.equal(await mine(gm), undefined);
    assert.equal(await scriptStatus(), 'completed');
    expectStatus(await call('POST', `${room}/join`, other), 409);
    s = await state(); assert.equal(s.body.room.status, 'ended');
  } finally {
    if (!disbanded) await call('POST', `${room}/disband`, gm);
  }
});

test('使用中的角色：已選在其他等待中房間的角色不能再選（#151）', async () => {
  const codes = [];
  try {
    for (const scriptId of scriptIds.slice(0, 2)) {
      const created = await call('POST', '', gm, { scriptId, ruleSystem: 'CoC 7e', maxPlayers: 2 });
      expectStatus(created, 201);
      codes.push(created.body.roomCode);
    }
    const [first, second] = codes.map((code) => `/${code}`);
    for (const room of [first, second]) expectStatus(await call('POST', `${room}/join`, pl), 200);
    expectStatus(await call('PATCH', `${first}/character`, pl, { characterId: characterIds[0] }), 200);
    const refused = await call('PATCH', `${second}/character`, pl, { characterId: characterIds[0] });
    expectStatus(refused, 409);
    assert.equal(refused.body.error.code, 'character-in-use');
    assert.match(refused.body.error.message, new RegExp(codes[0]));
    // 在同一間房間重新選同一個角色不算使用中
    expectStatus(await call('PATCH', `${first}/character`, pl, { characterId: characterIds[0] }), 200);
    // 離開第一間房間後就不再使用中
    expectStatus(await call('POST', `${first}/leave`, pl), 200);
    expectStatus(await call('PATCH', `${second}/character`, pl, { characterId: characterIds[0] }), 200);
  } finally {
    for (const code of codes) await call('POST', `/${code}/disband`, gm);
  }
});

test('最後一個空位：多人同時加入只能一人成功', async () => {
  const created = await call('POST', '', gm, { scriptId: scriptIds[2], ruleSystem: 'CoC 7e', maxPlayers: 1 });
  expectStatus(created, 201);
  const room = `/${created.body.roomCode}`;
  try {
    const results = await Promise.all([call('POST', `${room}/join`, pl), call('POST', `${room}/join`, other)]);
    assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
    const state = await call('GET', `${room}/state`, gm);
    expectStatus(state, 200);
    assert.equal(state.body.members.length, 2);
  } finally {
    expectStatus(await call('POST', `${room}/disband`, gm), 200);
  }
});

test('同一角色同時選進兩房只有一方成功，離房後可改選', async () => {
  const rooms = [];
  try {
    for (const scriptId of scriptIds.slice(0, 2)) {
      const result = await call('POST', '', gm, { scriptId, ruleSystem: 'CoC 7e', maxPlayers: 2 });
      expectStatus(result, 201);
      const room = '/' + result.body.roomCode;
      rooms.push(room);
      expectStatus(await call('POST', room + '/join', pl), 200);
    }
    const select = (room) => call('PATCH', room + '/character', pl, { characterId: characterIds[0] });
    const results = await Promise.all(rooms.map(select));
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    const winner = results.findIndex((r) => r.status === 200);
    assert.equal(results[1 - winner].body.error.code, 'character-in-use');
    expectStatus(await call('POST', rooms[winner] + '/leave', pl), 200);
    expectStatus(await select(rooms[1 - winner]), 200);
  } finally {
    for (const room of rooms) await call('POST', room + '/disband', gm);
  }
});

test('打開禁止既有角色：取消加入前建立的角色和準備，加入後建立的角色保留', async () => {
  const created = await call('POST', '', gm, { scriptId: scriptIds[2], ruleSystem: 'CoC 7e', maxPlayers: 2 });
  expectStatus(created, 201);
  const room = `/${created.body.roomCode}`;
  const newCharacterId = randomUUID();
  const forbid = (value) => call('PATCH', `${room}/settings`, gm, { settings: { disallowExistingCharacters: value } });
  const me = async () => {
    const state = await call('GET', `${room}/state`, pl); expectStatus(state, 200);
    const item = state.body.members.find((entry) => entry.userId === pl);
    return [item.characterId, item.isReady];
  };
  try {
    expectStatus(await call('POST', `${room}/join`, pl), 200);
    expectStatus(await call('PATCH', `${room}/character`, pl, { characterId: characterIds[0] }), 200);
    expectStatus(await call('PATCH', `${room}/ready`, pl, { isReady: true }), 200);
    expectStatus(await forbid(true), 200);
    assert.deepEqual(await me(), [null, false]);
    expectStatus(await call('PATCH', `${room}/character`, pl, { characterId: characterIds[0] }), 409);
    // 關掉開關不會自動選回來
    expectStatus(await forbid(false), 200);
    assert.deepEqual(await me(), [null, false]);
    await db.character.create({ data: { id: newCharacterId, ownerId: pl, name: '新調查員', ruleSystem: 'CoC 7e', ruleData: {} } });
    expectStatus(await call('PATCH', `${room}/character`, pl, { characterId: newCharacterId }), 200);
    expectStatus(await call('PATCH', `${room}/ready`, pl, { isReady: true }), 200);
    expectStatus(await forbid(true), 200);
    assert.deepEqual(await me(), [newCharacterId, true]);
  } finally {
    expectStatus(await call('POST', `${room}/disband`, gm), 200);
  }
});

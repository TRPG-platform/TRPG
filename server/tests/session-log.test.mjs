/* global fetch, process */
// 匯出團錄（docs/spectra/changes/session-log-export/specs/session-log-export/spec.md，#226）
// 執行：node --import tsx --test server/tests/session-log.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { gameInteractionRouter } from '../src/game-interaction/router.ts';
import { errorHandler } from '../src/errors.ts';

const uuid = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`;
const GM = uuid(1);
const A = uuid(2);
const B = uuid(3);
const GONE = uuid(4); // 已刪除帳號，也不在成員裡
const OUTSIDER = uuid(5);
const ROOM = uuid(10);
const OTHER_ROOM = uuid(11);
const SCRIPT = uuid(20);
const CHAR_A = uuid(30);
const at = (minute, ms = 0) => new Date(Date.UTC(2026, 11, 16, 12, minute, 0, ms));

/** 只支援這個功能用到的條件；沒看過的條件直接報錯，避免測試假裝通過 */
function matches(row, where) {
  return Object.entries(where).every(([key, expected]) => {
    if (key === 'OR') return expected.some((item) => matches(row, item));
    if (expected === null || typeof expected !== 'object') return row[key] === expected;
    if (Array.isArray(expected.in)) return expected.in.includes(row[key]);
    throw new Error(`假資料庫不支援的條件：${key}`);
  });
}

function fakeDb(overrides = {}) {
  let nextId = 100;
  const message = (senderId, channel, body, minute, extra = {}) => ({
    id: uuid(nextId++), roomId: ROOM, senderId, channel, body, recipientId: null, speakerNpcId: null, speakerName: null,
    imageId: null, imageMimeType: null, createdAt: at(minute), editedAt: null, deletedAt: null, ...extra,
  });
  const roll = (rollerId, minute, extra = {}) => ({
    id: uuid(nextId++), roomId: ROOM, rollerId, characterId: null, purpose: 'free', expression: '1d100', diceValues: [37],
    keptValues: [37], total: 37, skillId: null, skillName: null, target: null, difficulty: null, bonusDice: 0,
    resultLevel: null, resultLabel: null, isPassed: null, detail: {}, isHidden: false, createdAt: at(minute), ...extra,
  });
  const tables = {
    room: [{ id: ROOM, roomCode: 'ABC123', gmId: GM, scriptId: SCRIPT, ruleSystem: 'CoC 7e', status: 'playing', settings: {}, deletedAt: null }],
    roomMember: [
      { roomId: ROOM, userId: A, characterId: CHAR_A, joinedAt: at(1) },
      { roomId: ROOM, userId: B, characterId: null, joinedAt: at(2) },
      { roomId: ROOM, userId: GM, characterId: null, joinedAt: at(3) },
    ],
    user: [
      { id: GM, displayName: '主持人', deletedAt: null },
      { id: A, displayName: '玩家甲', deletedAt: null },
      { id: B, displayName: '玩家乙', deletedAt: null },
      { id: GONE, displayName: '不該出現的名字', deletedAt: at(0) },
    ],
    character: [{ id: CHAR_A, ownerId: A, name: '林晏', occupation: '記者', portraitUrl: null, ruleData: {}, deletedAt: null }],
    script: [{ id: SCRIPT, ownerId: GM, title: '第七位乘客', deletedAt: null }],
    note: [
      { roomId: ROOM, ownerId: A, content: '甲的備忘錄' },
      { roomId: ROOM, ownerId: GM, content: 'GM 的備忘錄' },
    ],
    message: [
      // 故意不照時間排
      message(GM, 'main', 'GM 回應', 23),
      message(A, 'main', '玩家發言', 21, { editedAt: at(22) }),
      message(GM, 'main', 'NPC 台詞', 24, { speakerNpcId: 'npc', speakerName: '車掌' }),
      message(GM, 'clue', '一張車票', 25, { imageId: uuid(90), imageMimeType: 'image/png' }),
      message(A, 'ooc', '場外閒聊', 26),
      message(A, 'whisper', '甲乙私訊', 27, { recipientId: B }),
      message(A, 'whisper', '甲對 GM 私訊', 28, { recipientId: GM }),
      message(GONE, 'main', '離開的人說過的話', 29),
      message(A, 'main', '刪掉的訊息', 30, { deletedAt: at(31) }),
      message(A, 'main', '別的房間', 30, { roomId: OTHER_ROOM }),
    ],
    diceRoll: [
      roll(A, 22, { purpose: 'skill', skillId: 'spot-hidden', skillName: '偵查', target: 60, difficulty: 'hard', bonusDice: 1,
        diceValues: [37, 67], resultLevel: 'positive', resultLabel: '成功', isPassed: false }),
      roll(A, 40, { isHidden: true }),
      roll(GM, 41, { isHidden: true, total: 99, diceValues: [99] }),
    ],
    ...overrides,
  };
  const queries = [];
  const table = (name) => {
    const find = async ({ where, orderBy }) => {
      queries.push({ name, where });
      const conditions = { ...where };
      for (const key of Object.keys(where)) if (key.includes('_')) { delete conditions[key]; Object.assign(conditions, where[key]); }
      const rows = tables[name].filter((row) => matches(row, conditions));
      return name === 'roomMember' && orderBy ? rows.sort((a, b) => a.joinedAt - b.joinedAt) : rows;
    };
    const first = async (args) => (await find(args))[0] ?? null;
    return { findMany: find, findFirst: first, findUnique: first };
  };
  return { queries, tables, ...Object.fromEntries(Object.keys(tables).map((name) => [name, table(name)])) };
}

before(() => { process.env.NODE_ENV = 'test'; process.env.ROOM_DEV_AUTH = 'true'; });
after(() => { delete process.env.NODE_ENV; delete process.env.ROOM_DEV_AUTH; });

async function request(db, userId, query = '', roomCode = 'ABC123') {
  const app = express();
  app.use('/api/v1/rooms/:roomCode', gameInteractionRouter(db));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/rooms/${roomCode}/session-log${query}`,
      { headers: userId ? { 'x-dev-user-id': userId } : {} });
    return { status: response.status, body: await response.json() };
  } finally { await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}
const ALL = '?include=ooc,whisper,note';
const bodies = (log, channel) => log.entries.filter((entry) => entry.channel === channel).map((entry) => entry.body);
const hiddenRolls = (log) => log.entries.filter((entry) => entry.kind === 'roll' && entry.isHidden);

test('沒有勾選時：只有主要頻道、線索、擲骰，其他連查都不查', async () => {
  const db = fakeDb();
  const { status, body } = await request(db, A);
  assert.equal(status, 200);
  assert.deepEqual([bodies(body, 'ooc'), bodies(body, 'whisper'), body.note], [[], [], null]);
  assert.equal(db.queries.some((query) => query.name === 'note'), false);
  assert.ok(bodies(body, 'main').includes('玩家發言'));
  assert.deepEqual(bodies(body, 'clue'), ['一張車票']);
});

test('Messages and rolls in time order：混在一起由舊到新，時間相同再比 id', async () => {
  const db = fakeDb();
  const { body } = await request(db, A, ALL);
  const times = body.entries.map((entry) => entry.createdAt);
  assert.deepEqual(times, [...times].sort());
  assert.deepEqual(body.entries.slice(0, 3).map((entry) => entry.body ?? entry.result.skillName), ['玩家發言', '偵查', 'GM 回應']);

  const same = fakeDb();
  for (const row of same.tables.message) row.createdAt = at(1);
  same.tables.diceRoll = [];
  const expected = same.tables.message.filter((row) => row.channel === 'main' && row.roomId === ROOM && !row.deletedAt)
    .sort((a, b) => (a.id < b.id ? -1 : 1)).map((row) => row.body);
  same.tables.message.reverse();
  assert.deepEqual(bodies((await request(same, A)).body, 'main'), expected);
});

test('私訊：每個人只有自己參與的，GM 也看不到別人之間的', async () => {
  for (const [userId, expected] of [[A, ['甲乙私訊', '甲對 GM 私訊']], [B, ['甲乙私訊']], [GM, ['甲對 GM 私訊']]]) {
    const db = fakeDb();
    const { body } = await request(db, userId, '?include=whisper');
    assert.deepEqual(bodies(body, 'whisper'), expected);
    assert.deepEqual(bodies(body, 'ooc'), []);
    // 資料庫查詢就要限制寄件人或收件人是自己
    assert.match(JSON.stringify(db.queries.find((query) => query.name === 'message').where),
      new RegExp(`"senderId":"${userId}".*"recipientId":"${userId}"`));
  }
  const { body } = await request(fakeDb(), A, '?include=whisper');
  const whisper = body.entries.find((entry) => entry.channel === 'whisper');
  assert.deepEqual([whisper.speakerName, whisper.recipientName], ['玩家甲', '玩家乙']);
});

test('暗骰：擲骰者和 GM 有結果，其他玩家只知道誰、什麼時候', async () => {
  const results = async (userId) => hiddenRolls((await request(fakeDb(), userId)).body).map((entry) => entry.result?.total ?? null);
  assert.deepEqual(await results(A), [37, null]);
  assert.deepEqual(await results(GM), [37, 99]);
  assert.deepEqual(await results(B), [null, null]);
  const { body } = await request(fakeDb(), B);
  assert.deepEqual(hiddenRolls(body)[0], { kind: 'roll', rollerName: '林晏', isHidden: true, result: null, createdAt: at(40).toISOString() });
});

test('公開擲骰：大家都有完整結果', async () => {
  for (const userId of [GM, A, B]) {
    const { body } = await request(fakeDb(), userId);
    assert.deepEqual(body.entries.find((entry) => entry.kind === 'roll' && !entry.isHidden), {
      kind: 'roll', rollerName: '林晏', isHidden: false, createdAt: at(22).toISOString(),
      result: { expression: '1d100', diceValues: [37, 67], total: 37, skillName: '偵查', target: 60, difficulty: 'hard', bonusDice: 1, resultLabel: '成功' },
    });
  }
});

test('場外：勾選後每個人都有全部', async () => {
  for (const userId of [GM, A, B]) assert.deepEqual(bodies((await request(fakeDb(), userId, '?include=ooc')).body, 'ooc'), ['場外閒聊']);
});

test('備忘錄：只有自己的；沒寫過是空字串', async () => {
  for (const [userId, expected] of [[A, '甲的備忘錄'], [GM, 'GM 的備忘錄'], [B, '']]) {
    assert.equal((await request(fakeDb(), userId, '?include=note')).body.note, expected);
  }
});

test('已刪除的訊息和別的房間的訊息都不出現', async () => {
  const text = JSON.stringify((await request(fakeDb(), GM, ALL)).body);
  assert.doesNotMatch(text, /刪掉的訊息|別的房間/);
});

test('名稱：角色名稱、GM 顯示名稱、NPC 當下的名字、場外用顯示名稱、刪除的帳號；不帶使用者 id', async () => {
  const { body } = await request(fakeDb(), A, ALL);
  const find = (text) => body.entries.find((entry) => entry.body === text);
  assert.equal(find('玩家發言').speakerName, '林晏');
  assert.equal(find('玩家發言').isEdited, true);
  assert.equal(find('GM 回應').speakerName, '主持人');
  assert.deepEqual([find('NPC 台詞').speakerName, find('NPC 台詞').isNpc], ['車掌', true]);
  assert.equal(find('場外閒聊').speakerName, '玩家甲');
  assert.equal(find('離開的人說過的話').speakerName, '已刪除的使用者');
  assert.deepEqual([find('一張車票').hasImage, find('GM 回應').hasImage], [true, false]);
  const text = JSON.stringify(body);
  for (const id of [GM, A, B, GONE, '不該出現的名字']) assert.equal(text.includes(id), false);
});

test('成員列表：GM 在最前面，附角色、職業、HP、SAN', async () => {
  const { body } = await request(fakeDb(), B);
  assert.deepEqual([body.roomCode, body.scriptTitle, body.ruleSystem], ['ABC123', '第七位乘客', 'CoC 7e']);
  assert.ok(!Number.isNaN(Date.parse(body.exportedAt)));
  assert.deepEqual(body.members.map((member) => [member.role, member.displayName, member.characterName, member.occupation]),
    [['gm', '主持人', null, null], ['pl', '玩家甲', '林晏', '記者'], ['pl', '玩家乙', null, null]]);
  assert.equal(typeof body.members[1].hp.max, 'number');
  assert.equal(typeof body.members[1].san.current, 'number');
  assert.deepEqual([body.members[2].hp, body.members[2].san], [null, null]);
});

test('劇本已刪除或沒有名稱：scriptTitle 是 null', async () => {
  const script = { id: SCRIPT, ownerId: GM, title: '第七位乘客', deletedAt: null };
  for (const change of [{ deletedAt: at(1) }, { title: ' ' }]) {
    assert.equal((await request(fakeDb({ script: [{ ...script, ...change }] }), A)).body.scriptTitle, null);
  }
});

test('房間結束後仍可匯出；沒有任何紀錄時是空陣列', async () => {
  const db = fakeDb({ message: [], diceRoll: [] });
  db.tables.room[0].status = 'ended';
  const { status, body } = await request(db, A);
  assert.equal(status, 200);
  assert.deepEqual(body.entries, []);
});

test('錯誤：未登入 401、非成員 403、房間不存在 404、不認得的 include 400', async () => {
  assert.equal((await request(fakeDb(), null)).status, 401);
  const outsider = await request(fakeDb(), OUTSIDER, ALL);
  assert.equal(outsider.status, 403);
  assert.deepEqual(Object.keys(outsider.body), ['error']);
  assert.equal((await request(fakeDb(), A, '', 'ZZZ999')).status, 404);
  for (const query of ['?include=dice', '?include=ooc,all', '?include=OOC']) {
    assert.equal((await request(fakeDb(), A, query)).status, 400, query);
  }
  assert.equal((await request(fakeDb(), A, '?include=')).status, 200);
});

/* global process, fetch, FormData */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Blob, Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { URL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { setTimeout as schedule, clearTimeout } from 'node:timers';
import bcrypt from 'bcryptjs';
import { deriveSheet, normalizeRuleData } from '@takoyaki/shared';
import { io as connect } from 'socket.io-client';
import { db } from '../dist/db.js';

const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, '127.0.0.1');
assert.equal(database.pathname, '/takoyaki_integration_test');
const origin = process.env.ROOM_TEST_ORIGIN;
assert.equal(origin, 'http://127.0.0.1:5391');

function waitForRoomEvent(socket, predicate) {
  return new Promise((resolve, reject) => {
    const timer = schedule(() => {
      socket.off('room.event', onEvent);
      reject(new Error('等待即時房間狀態逾時'));
    }, 5000);
    function onEvent(event) {
      if (!predicate(event)) return;
      clearTimeout(timer);
      socket.off('room.event', onEvent);
      resolve(event);
    }
    socket.on('room.event', onEvent);
  });
}

test('第七位乘客：登入、權限、遊戲互動及即時連線', async () => {
  const suffix = randomUUID();
  const password = 'TestPassword123';
  const passwordHash = await bcrypt.hash(password, 10);
  const users = [];
  const registrationEmail = `testreg${suffix.slice(0, 8)}@example.test`;
  let roomCode;
  let secondRoomCode;
  let publicRoomCode;
  let laterRoomCode;
  let expiredRoomCode;
  const sockets = [];
  async function send(path, { cookie, method = 'GET', body } = {}) {
    const response = await fetch(origin + path, {
      method,
      headers: { ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return response;
  }
  try {
    for (const label of ['a', 'b', 'c', 'd']) {
      const email = `integration-${suffix}-${label}@example.test`;
      const user = await db.user.create({ data: { email, displayName: `測試${label}`, passwordHash } });
      users.push(user);
    }
    async function login(user) {
      const response = await send('/api/v1/auth/login', { method: 'POST', body: { email: user.email, password } });
      assert.equal(response.status, 200);
      const cookie = response.headers.get('set-cookie')?.split(';')[0];
      assert.ok(cookie?.startsWith('sid='));
      return cookie;
    }
    const cookieA = await login(users[0]);
    const cookieB = await login(users[1]);
    const cookieC = await login(users[2]);
    const cookieD = await login(users[3]);
    const verificationCode = '104729';
    await db.emailVerificationCode.create({ data: { email: registrationEmail,
      codeHash: await bcrypt.hash(verificationCode, 10), expiresAt: new Date(Date.now() + 600000) } });
    const registerBody = { email: registrationEmail, displayName: '註冊測試', password,
      passwordConfirm: password, verificationCode };
    const wrongCode = await send('/api/v1/auth/register', { method: 'POST', body: { ...registerBody, verificationCode: '000000' } });
    assert.equal(wrongCode.status, 400);
    const registered = await send('/api/v1/auth/register', { method: 'POST', body: registerBody });
    assert.equal(registered.status, 201, await registered.clone().text());
    const registeredUser = await registered.json();
    users.push(registeredUser);
    assert.ok(registered.headers.get('set-cookie')?.startsWith('sid='));
    assert.equal(await db.emailVerificationCode.findUnique({ where: { email: registrationEmail } }), null);
    assert.equal((await send('/api/v1/auth/register', { method: 'POST', body: registerBody })).status, 409);
    const createdCharacterResponse = await send('/api/v1/characters', {
      cookie: cookieB, method: 'POST', body: { name: '測試調查員' },
    });
    assert.equal(createdCharacterResponse.status, 201, await createdCharacterResponse.clone().text());
    const createdCharacter = await createdCharacterResponse.json();
    const characterList = await send('/api/v1/characters', { cookie: cookieB });
    assert.ok((await characterList.json()).some((item) => item.id === createdCharacter.id));
    await delay(10);
    const savedCharacter = await send(`/api/v1/characters/${createdCharacter.id}`, {
      cookie: cookieB, method: 'PUT', body: { ...createdCharacter, name: '更新後的調查員' },
    });
    assert.equal(savedCharacter.status, 200, await savedCharacter.clone().text());
    assert.equal((await savedCharacter.json()).name, '更新後的調查員');
    const staleSave = await send(`/api/v1/characters/${createdCharacter.id}`, {
      cookie: cookieB, method: 'PUT', body: { ...createdCharacter, name: '過期的修改' },
    });
    assert.equal(staleSave.status, 409);
    const unauth = await send('/api/v1/scripts');
    assert.equal(unauth.status, 401);
    const fixture = JSON.parse(await readFile(new URL('../../tests/fixtures/seventh-passenger.json', import.meta.url), 'utf8'));
    const created = await send('/api/v1/scripts', { cookie: cookieA, method: 'POST', body: fixture });
    assert.equal(created.status, 201, await created.clone().text());
    const script = await created.json();
    assert.equal(script.ownerId, users[0].id);
    assert.equal(script.title, '第七位乘客');
    assert.equal(script.content.chapters.length, 4);
    assert.equal(script.content.scenes.filter((scene) => !scene.parentId).length, 6);
    assert.equal(script.content.npcs.length, 8);
    const publicRoomResponse = await send('/api/v1/rooms', { cookie: cookieA, method: 'POST',
      body: { scriptId: script.id, ruleSystem: 'CoC 7e', maxPlayers: 2, isPublic: true,
        scheduledAt: new Date(Date.now() + 86400000).toISOString() } });
    assert.equal(publicRoomResponse.status, 201);
    publicRoomCode = (await publicRoomResponse.json()).roomCode;
    const publicList = await send('/api/v1/rooms/recruiting?sort=created');
    assert.equal(publicList.status, 200);
    const publicCard = (await publicList.json()).find((item) => item.roomCode === publicRoomCode);
    assert.equal(publicCard.title, '第七位乘客');
    assert.equal(publicCard.coverUrl, fixture.coverUrl);
    assert.equal(publicCard.joinedCount, 0);
    assert.equal(publicCard.content, undefined);
    await delay(10);
    const laterRoom = await send('/api/v1/rooms', { cookie: cookieA, method: 'POST',
      body: { scriptId: script.id, ruleSystem: 'CoC 7e', maxPlayers: 2, isPublic: true,
        scheduledAt: new Date(Date.now() + 172800000).toISOString() } });
    assert.equal(laterRoom.status, 201);
    laterRoomCode = (await laterRoom.json()).roomCode;
    const expiredRoom = await send('/api/v1/rooms', { cookie: cookieA, method: 'POST',
      body: { scriptId: script.id, ruleSystem: 'CoC 7e', maxPlayers: 2, isPublic: true,
        scheduledAt: new Date(Date.now() - 86400000).toISOString() } });
    assert.equal(expiredRoom.status, 201);
    expiredRoomCode = (await expiredRoom.json()).roomCode;
    const sortedByTime = await (await send('/api/v1/rooms/recruiting?sort=scheduled')).json();
    const timeCodes = sortedByTime.map((item) => item.roomCode);
    assert.ok(timeCodes.includes(publicRoomCode) && timeCodes.includes(laterRoomCode));
    assert.ok(timeCodes.indexOf(publicRoomCode) < timeCodes.indexOf(laterRoomCode));
    assert.equal(timeCodes.includes(expiredRoomCode), false);
    const sortedByCreated = await (await send('/api/v1/rooms/recruiting?sort=created')).json();
    const createdCodes = sortedByCreated.map((item) => item.roomCode);
    assert.ok(createdCodes.indexOf(laterRoomCode) < createdCodes.indexOf(publicRoomCode));
    assert.equal((await send(`/api/v1/rooms/${publicRoomCode}/disband`, { cookie: cookieA, method: 'POST' })).status, 200);
    const endedMessage = await send(`/api/v1/rooms/${publicRoomCode}/messages`, { cookie: cookieA, method: 'POST',
      body: { channel: 'main', body: '解散後不應送出' } });
    assert.equal(endedMessage.status, 409);
    const afterDisband = await send('/api/v1/rooms/recruiting');
    assert.equal((await afterDisband.json()).some((item) => item.roomCode === publicRoomCode), false);
    assert.equal((await send(`/api/v1/scripts/${script.id}`, { cookie: cookieB })).status, 404);
    const stolenScript = await send('/api/v1/rooms', { cookie: cookieB, method: 'POST',
      body: { scriptId: script.id, ruleSystem: 'CoC 7e', maxPlayers: 2 } });
    assert.equal(stolenScript.status, 404);
    const room = await send('/api/v1/rooms', { cookie: cookieA, method: 'POST',
      body: { scriptId: script.id, ruleSystem: 'CoC 7e', maxPlayers: 2 } });
    assert.equal(room.status, 201, await room.clone().text());
    roomCode = (await room.json()).roomCode;
    const state = await send(`/api/v1/rooms/${roomCode}/state`, { cookie: cookieA });
    assert.equal(state.status, 200);
    const stateBody = await state.json();
    assert.equal(stateBody.room.gmId, users[0].id);
    assert.equal(stateBody.currentUserId, users[0].id);
    assert.equal(stateBody.script.title, '第七位乘客');
    assert.equal(stateBody.script.content, undefined);
    assert.equal(stateBody.members[0].displayName, users[0].displayName);
    assert.equal((await send(`/api/v1/rooms/${roomCode}/state`, { cookie: cookieB })).status, 403);
    assert.equal((await send(`/api/v1/rooms/${roomCode}/join`, { cookie: cookieB, method: 'POST' })).status, 200);
    const otherCharacter = await db.character.create({ data: { ownerId: users[0].id, name: 'GM test',
      ruleSystem: 'CoC 7e', ruleData: {} } });
    const ownCharacter = await db.character.create({ data: { ownerId: users[1].id, name: 'PL test', portraitUrl: '/api/uploads/test-pl.png',
      ruleSystem: 'CoC 7e', ruleData: {} } });
    const choose = (characterId) => send(`/api/v1/rooms/${roomCode}/character`, { cookie: cookieB,
      method: 'PATCH', body: { characterId } });
    assert.equal((await choose(otherCharacter.id)).status, 404);
    assert.equal((await choose(ownCharacter.id)).status, 200);
    assert.equal((await send(`/api/v1/characters/${ownCharacter.id}`, { cookie: cookieB, method: 'DELETE' })).status, 409);
    const characterDetail = await send(`/api/v1/characters/${ownCharacter.id}`, { cookie: cookieB });
    assert.equal(characterDetail.status, 200);
    const sheet = await characterDetail.json();
    const expectedDex = deriveSheet(normalizeRuleData(sheet.ruleData), sheet.occupation).attributes.DEX.current;
    const check = await send(`/api/v1/rooms/${roomCode}/skill-checks`, { cookie: cookieB, method: 'POST',
      body: { skillId: 'DEX', target: 999 } });
    assert.equal(check.status, 201, await check.clone().text());
    assert.equal((await check.json()).target, expectedDex);
    const playerStateResponse = await send(`/api/v1/rooms/${roomCode}/state`, { cookie: cookieB });
    const playerState = await playerStateResponse.json();
    assert.equal(playerState.currentUserId, users[1].id);
    assert.equal(playerState.script.content, undefined);
    assert.equal(playerState.members.find((item) => item.userId === users[1].id).characterName, 'PL test');
    assert.equal((await send(`/api/v1/rooms/${roomCode}/join`, { cookie: cookieC, method: 'POST' })).status, 200);
    const base = `/api/v1/rooms/${roomCode}`;
    const skillPath = `${base}/skill-checks`;
    const hardCheck = { skillId: 'DEX', difficulty: 'hard', bonusDice: -1, isHidden: true };
    assert.equal((await send(skillPath, { cookie: cookieB, method: 'POST',
      body: { ...hardCheck, difficulty: 'invalid' } })).status, 400);
    assert.equal((await send(skillPath, { cookie: cookieB, method: 'POST',
      body: { ...hardCheck, bonusDice: 3 } })).status, 400);
    const hiddenCheck = await send(skillPath, { cookie: cookieB, method: 'POST', body: hardCheck });
    assert.equal(hiddenCheck.status, 201, await hiddenCheck.clone().text());
    const hiddenSkill = await hiddenCheck.json();
    assert.equal(hiddenSkill.target, expectedDex);
    assert.equal(hiddenSkill.difficulty, 'hard');
    assert.equal(hiddenSkill.bonusDice, -1);
    assert.equal(hiddenSkill.isHidden, true);
    assert.equal(hiddenSkill.diceValues.length, 2);
    assert.equal(hiddenSkill.total, Math.max(...hiddenSkill.diceValues));
    assert.equal(hiddenSkill.isPassed, ['大成功', '極限成功', '困難成功'].includes(hiddenSkill.resultLabel));

    for (const [cookie, canSee] of [[cookieA, true], [cookieB, true], [cookieC, false]]) {
      const history = await send(`${base}/dice-rolls`, { cookie });
      assert.equal(history.status, 200);
      const item = (await history.json()).find((roll) => roll.id === hiddenSkill.id);
      assert.equal(item?.isHidden, true);
      for (const field of ['total', 'diceValues', 'target', 'difficulty', 'bonusDice', 'resultLabel', 'isPassed', 'detail']) {
        assert.deepEqual(item[field], canSee ? hiddenSkill[field] : null);
      }
    }
    const racingCharacterResponse = await send('/api/v1/characters', { cookie: cookieC, method: 'POST',
      body: { name: '選角刪除競爭測試' } });
    assert.equal(racingCharacterResponse.status, 201);
    const racingCharacter = await racingCharacterResponse.json();
    const [chooseRace, deleteRace] = await Promise.all([
      send(`${base}/character`, { cookie: cookieC, method: 'PATCH', body: { characterId: racingCharacter.id } }),
      send(`/api/v1/characters/${racingCharacter.id}`, { cookie: cookieC, method: 'DELETE' }),
    ]);
    assert.ok((chooseRace.status === 200 && deleteRace.status === 409) || (chooseRace.status === 404 && deleteRace.status === 204),
      `選角 ${chooseRace.status}、刪除 ${deleteRace.status}，不應同時成功`);
    const roomSummary = await send(`${base}/members/${users[1].id}/character/summary`, { cookie: cookieC });
    assert.equal(roomSummary.status, 200);
    const summaryBody = await roomSummary.json();
    assert.equal(summaryBody.name, 'PL test');
    assert.equal(summaryBody.ruleData, undefined);
    assert.equal((await send(`${base}/members/${users[1].id}/character/summary`, { cookie: cookieD })).status, 403);
    const deniedClue = await send(`${base}/messages`, { cookie: cookieB, method: 'POST',
      body: { channel: 'clue', body: '玩家不可發布' } });
    assert.equal(deniedClue.status, 403);
    const clueResponse = await send(`${base}/messages`, { cookie: cookieA, method: 'POST',
      body: { channel: 'clue', body: 'GM 發布的線索' } });
    assert.equal(clueResponse.status, 201, await clueResponse.clone().text());
    const clueId = (await clueResponse.json()).id;
    const playerClues = await send(`${base}/messages?channel=clue`, { cookie: cookieC });
    assert.ok((await playerClues.json()).some((item) => item.id === clueId));
    assert.equal((await send(`${base}/messages/${clueId}`, { cookie: cookieC, method: 'PATCH', body: { body: '不可編輯' } })).status, 403);
    assert.equal((await send(`${base}/messages/${clueId}`, { cookie: cookieC, method: 'DELETE' })).status, 403);
    assert.equal((await send(`${base}/messages?channel=main`, { cookie: cookieD })).status, 403);
    const publicMessage = await send(`${base}/messages`, { cookie: cookieA, method: 'POST',
      body: { channel: 'main', body: 'main message' } });
    assert.equal(publicMessage.status, 201, await publicMessage.clone().text());
    const publicId = (await publicMessage.json()).id;
    const mainList = await send(`${base}/messages?channel=main`, { cookie: cookieB });
    assert.equal(mainList.status, 200);
    assert.ok((await mainList.json()).some((item) => item.id === publicId));
    const deniedEdit = await send(`${base}/messages/${publicId}`, { cookie: cookieB, method: 'PATCH',
      body: { body: '不應成功的修改' } });
    assert.equal(deniedEdit.status, 403);
    const editMessage = await send(`${base}/messages/${publicId}`, { cookie: cookieA, method: 'PATCH',
      body: { body: '已修改的訊息' } });
    assert.equal(editMessage.status, 200);
    assert.equal((await editMessage.json()).body, '已修改的訊息');
    const oocPost = await send(`${base}/messages`, { cookie: cookieB, method: 'POST',
      body: { channel: 'ooc', body: '場外訊息' } });
    assert.equal(oocPost.status, 201);
    const oocId = (await oocPost.json()).id;
    const oocList = await send(`${base}/messages?channel=ooc`, { cookie: cookieA });
    assert.ok((await oocList.json()).some((item) => item.id === oocId));
    const mainAfterOoc = await send(`${base}/messages?channel=main`, { cookie: cookieA });
    assert.equal((await mainAfterOoc.json()).some((item) => item.id === oocId), false);
    const whisper = await send(`${base}/messages`, { cookie: cookieB, method: 'POST',
      body: { channel: 'whisper', body: 'private message', recipientId: users[2].id } });
    assert.equal(whisper.status, 201, await whisper.clone().text());
    const whisperId = (await whisper.json()).id;
    const pair = `participants=${users[1].id},${users[2].id}`;
    const ownWhispers = await send(`${base}/messages?channel=whisper&${pair}`, { cookie: cookieC });
    assert.equal(ownWhispers.status, 200);
    assert.ok((await ownWhispers.json()).some((item) => item.id === whisperId));
    assert.equal((await send(`${base}/messages?channel=whisper&${pair}`, { cookie: cookieA })).status, 404);
    const playerThreads = await send(`${base}/whisper-threads`, { cookie: cookieC });
    assert.ok((await playerThreads.json()).some((thread) => thread.participantIds.includes(users[1].id)));
    const gmThreads = await send(`${base}/whisper-threads`, { cookie: cookieA });
    assert.equal((await gmThreads.json()).some((thread) => thread.participantIds.includes(users[1].id)), false);
    assert.equal((await send(`${base}/messages/${publicId}`, { cookie: cookieA, method: 'DELETE' })).status, 200);
    const afterDelete = await send(`${base}/messages?channel=main`, { cookie: cookieB });
    assert.equal(afterDelete.status, 200);
    assert.equal((await afterDelete.json()).some((item) => item.id === publicId), false);
    const roll = await send(`${base}/dice-rolls`, { cookie: cookieB, method: 'POST',
      body: { expression: '1d6', isHidden: true } });
    assert.equal(roll.status, 201, await roll.clone().text());
    const rollBody = await roll.json();
    assert.ok(rollBody.total >= 1 && rollBody.total <= 6);
    const batchResponse = await send(`${base}/dice-rolls/batch`, { cookie: cookieB, method: 'POST',
      body: { expression: '3d6', rounds: 2, isHidden: true } });
    assert.equal(batchResponse.status, 201, await batchResponse.clone().text());
    const batch = await batchResponse.json();
    assert.equal(batch.length, 2);
    for (const [index, item] of batch.entries()) {
      assert.equal(item.diceValues.length, 3);
      assert.equal(item.total, item.diceValues.reduce((sum, value) => sum + value, 0));
      assert.equal(item.detail.batchIndex, index);
      assert.equal(item.detail.batchCount, 2);
      assert.equal(item.detail.batchId, batch[0].detail.batchId);
    }
    const otherBatchView = await send(`${base}/dice-rolls`, { cookie: cookieC });
    const otherBatch = (await otherBatchView.json()).filter((item) => batch.some((row) => row.id === item.id));
    assert.equal(otherBatch.length, 2);
    assert.ok(otherBatch.every((item) => item.total === null && item.detail === null));
    const beforeInvalidBatch = await db.diceRoll.count({ where: { roomId: batch[0].roomId } });
    const invalidBatch = await send(`${base}/dice-rolls/batch`, { cookie: cookieB, method: 'POST',
      body: { expression: '150d6+150d6', rounds: 2, isHidden: false } });
    assert.equal(invalidBatch.status, 400);
    assert.equal(await db.diceRoll.count({ where: { roomId: batch[0].roomId } }), beforeInvalidBatch);
    const tooManyDice = await send(`${base}/dice-rolls`, { cookie: cookieB, method: 'POST',
      body: { expression: '150d6+150d6', isHidden: false } });
    assert.equal(tooManyDice.status, 400);
    const gmRolls = await send(`${base}/dice-rolls`, { cookie: cookieA });
    assert.equal(gmRolls.status, 200);
    assert.equal((await gmRolls.json()).find((item) => item.id === rollBody.id)?.total, rollBody.total);
    const otherRolls = await send(`${base}/dice-rolls`, { cookie: cookieC });
    assert.equal(otherRolls.status, 200);
    assert.equal((await otherRolls.json()).find((item) => item.id === rollBody.id)?.total, null);
    const ownNote = await send(`${base}/notes/me`, { cookie: cookieB, method: 'PUT', body: { content: 'private note' } });
    assert.equal(ownNote.status, 200);
    const otherNote = await send(`${base}/notes/me`, { cookie: cookieC });
    assert.equal(otherNote.status, 200);
    assert.equal((await otherNote.json()).content, '');
    const otherRoomNpcId = randomUUID();
    const dScriptResponse = await send('/api/v1/scripts', { cookie: cookieD, method: 'POST', body: {
      ...fixture, content: { ...fixture.content, npcs: [
        { ...fixture.content.npcs[0], id: otherRoomNpcId }, ...fixture.content.npcs.slice(1),
      ] },
    } });
    assert.equal(dScriptResponse.status, 201);
    const dScript = await dScriptResponse.json();
    const dRoomResponse = await send('/api/v1/rooms', { cookie: cookieD, method: 'POST',
      body: { scriptId: dScript.id, ruleSystem: 'CoC 7e', maxPlayers: 2 } });
    assert.equal(dRoomResponse.status, 201);
    secondRoomCode = (await dRoomResponse.json()).roomCode;
    const socketFor = (cookie, code) => {
      const socket = connect(origin, { auth: { roomCode: code }, extraHeaders: { cookie },
        reconnection: false, forceNew: true });
      sockets.push(socket);
      return socket;
    };
    const socketA = socketFor(cookieA, roomCode);
    const socketB = socketFor(cookieB, roomCode);
    const socketC = socketFor(cookieC, roomCode);
    const socketD = socketFor(cookieD, secondRoomCode);
    await Promise.all([once(socketA, 'connect'), once(socketB, 'connect'), once(socketC, 'connect'), once(socketD, 'connect')]);
    const deniedSocket = socketFor(cookieD, roomCode);
    const [connectionError] = await once(deniedSocket, 'connect_error');
    assert.equal(connectionError.message, 'forbidden');
    let leaked = false;
    socketD.on('room.event', () => { leaked = true; });
    const incoming = once(socketB, 'room.event');
    const ack = await new Promise((resolve) => socketA.emit('preview.message', '連線測試', resolve));
    const [event] = await incoming;
    assert.equal(ack.ok, true);
    assert.equal(event.payload.text, '連線測試');
    await delay(150);
    assert.equal(leaked, false);
    const liveMain = once(socketB, 'room.event');
    const livePost = await send(`${base}/messages`, { cookie: cookieA, method: 'POST',
      body: { channel: 'main', body: '正式頻道即時訊息' } });
    assert.equal(livePost.status, 201, await livePost.clone().text());
    const [mainEvent] = await liveMain;
    assert.equal(mainEvent.type, 'message.created');
    assert.equal(mainEvent.payload.body, '正式頻道即時訊息');
    let gmGotWhisper = false;
    socketA.on('room.event', (item) => { if (item.type === 'message.created' && item.payload.channel === 'whisper') gmGotWhisper = true; });
    const liveWhisper = once(socketC, 'room.event');
    const whisperPost = await send(`${base}/messages`, { cookie: cookieB, method: 'POST',
      body: { channel: 'whisper', body: '正式私訊即時訊息', recipientId: users[2].id } });
    assert.equal(whisperPost.status, 201, await whisperPost.clone().text());
    const [whisperEvent] = await liveWhisper;
    assert.equal(whisperEvent.type, 'message.created');
    assert.equal(whisperEvent.payload.body, '正式私訊即時訊息');
    await delay(150);
    assert.equal(gmGotWhisper, false);
    assert.equal(leaked, false);
    const gmLiveRoll = once(socketA, 'room.event');
    const playerLiveRoll = once(socketC, 'room.event');
    const liveRollResponse = await send(`${base}/dice-rolls`, { cookie: cookieB, method: 'POST',
      body: { expression: '1d6', isHidden: true } });
    assert.equal(liveRollResponse.status, 201, await liveRollResponse.clone().text());
    const liveRoll = await liveRollResponse.json();
    const [gmRollEvent] = await gmLiveRoll;
    const [playerRollEvent] = await playerLiveRoll;
    assert.equal(gmRollEvent.type, 'dice.rolled');
    assert.equal(gmRollEvent.payload.total, liveRoll.total);
    assert.equal(playerRollEvent.type, 'dice.rolled');
    assert.equal(playerRollEvent.payload.total, null);
    assert.equal(playerRollEvent.payload.diceValues, null);
    let unauthorizedRoomEvent = false;
    const watchDenied = (item) => { if (item.type === 'room.updated') unauthorizedRoomEvent = true; };
    socketA.on('room.event', watchDenied);
    const beforeDenied = await send(`${base}/state`, { cookie: cookieA });
    const versionBeforeDenied = (await beforeDenied.json()).version;
    const deniedSetting = await send(`${base}/settings`, { cookie: cookieB, method: 'PATCH',
      body: { settings: { enableEffects: false } } });
    assert.equal(deniedSetting.status, 403);
    const afterDenied = await send(`${base}/state`, { cookie: cookieA });
    assert.equal((await afterDenied.json()).version, versionBeforeDenied);
    await delay(150);
    socketA.off('room.event', watchDenied);
    assert.equal(unauthorizedRoomEvent, false);
    const characterC = await db.character.create({ data: { ownerId: users[2].id, name: 'PL2 test',
      ruleSystem: 'CoC 7e', ruleData: {} } });
    assert.equal((await send(`${base}/character`, { cookie: cookieC, method: 'PATCH',
      body: { characterId: characterC.id } })).status, 200);
    assert.equal((await send(`${base}/ready`, { cookie: cookieB, method: 'PATCH',
      body: { isReady: true } })).status, 200);
    assert.equal((await send(`${base}/ready`, { cookie: cookieC, method: 'PATCH',
      body: { isReady: true } })).status, 200);
    const gmLobby = await (await send(base + '/state', { cookie: cookieA })).json();
    const playerRow = gmLobby.members.find((item) => item.userId === users[1].id);
    assert.equal(playerRow.isReady, true);
    assert.equal(playerRow.characterName, 'PL test');
    assert.equal(playerRow.characterPortraitUrl, '/api/uploads/test-pl.png');
    const beforeStart = await send(`${base}/state`, { cookie: cookieB });
    const previousVersion = (await beforeStart.json()).version;
    const waitingForStart = waitForRoomEvent(socketB, (item) =>
      item.type === 'room.updated' && item.payload.status === 'playing');
    const started = await send(`${base}/start`, { cookie: cookieA, method: 'POST' });
    assert.equal(started.status, 200, await started.clone().text());
    const roomEvent = await waitingForStart;
    assert.equal(roomEvent.type, 'room.updated');
    assert.equal(roomEvent.payload.status, 'playing');
    assert.equal(roomEvent.version, previousVersion + 1);
    const afterStart = await send(`${base}/state`, { cookie: cookieB });
    assert.equal((await afterStart.json()).room.status, 'playing');
    const npc = script.content.npcs[0];
    const speakersPath = `${base}/messages/speakers`;
    assert.equal((await send(speakersPath, { cookie: cookieB })).status, 403);
    const speakersResponse = await send(speakersPath, { cookie: cookieA });
    assert.equal(speakersResponse.status, 200);
    const speakers = await speakersResponse.json();
    assert.equal(speakers.length, script.content.npcs.length);
    assert.deepEqual(speakers.find((item) => item.id === npc.id), {
      id: npc.id, name: npc.name.trim(), imageUrl: npc.imageUrl ?? null,
    });
    assert.equal(speakers.some((item) => item.id === otherRoomNpcId), false);
    const npcMessage = { channel: 'main', body: 'NPC 發言測試', speakerNpcId: npc.id };
    const postNpc = (cookie, body) => send(`${base}/messages`, { cookie, method: 'POST', body });
    assert.equal((await postNpc(cookieB, npcMessage)).status, 403);
    assert.equal((await postNpc(cookieA, { ...npcMessage, channel: 'ooc' })).status, 403);
    assert.equal((await postNpc(cookieA, { ...npcMessage, speakerNpcId: otherRoomNpcId })).status, 400);
    // 等前面 GM 訊息的一秒限速視窗過去，再驗證 NPC 發言。
    await delay(1100);
    const npcResponse = await postNpc(cookieA, { ...npcMessage, speakerName: '不得使用前端提供的名稱' });
    assert.equal(npcResponse.status, 201, await npcResponse.clone().text());
    const originalMessage = await npcResponse.json();
    assert.equal(originalMessage.speakerNpcId, npc.id);
    assert.equal(originalMessage.speakerName, npc.name.trim());

    const renamedNpc = { ...npc, name: '更新後的 NPC 名稱' };
    const scriptUpdate = await send(`/api/v1/scripts/${script.id}`, {
      cookie: cookieA, method: 'PATCH', body: { content: {
        ...script.content, npcs: [renamedNpc, ...script.content.npcs.slice(1)],
      } },
    });
    assert.equal(scriptUpdate.status, 200, await scriptUpdate.clone().text());
    const nextNpcResponse = await postNpc(cookieA, npcMessage);
    assert.equal(nextNpcResponse.status, 201, await nextNpcResponse.clone().text());
    const nextMessage = await nextNpcResponse.json();
    assert.equal(nextMessage.speakerName, renamedNpc.name);
    const npcHistory = await send(`${base}/messages?channel=main`, { cookie: cookieB });
    assert.equal(npcHistory.status, 200);
    const playerHistory = await npcHistory.json();
    assert.equal(playerHistory.find((item) => item.id === originalMessage.id)?.speakerName, npc.name.trim());
    assert.equal(playerHistory.find((item) => item.id === nextMessage.id)?.speakerName, renamedNpc.name);

    const roomCharacterPath = `${base}/members/${users[1].id}/character`;
    assert.equal((await send(roomCharacterPath, { cookie: cookieC })).status, 403);
    const gmCharacter = await send(roomCharacterPath, { cookie: cookieA });
    assert.equal(gmCharacter.status, 200);
    const beforeStats = await gmCharacter.json();
    const statsPath = `${base}/members/${users[1].id}/stats`;
    assert.equal((await send(statsPath, { cookie: cookieC, method: 'PATCH',
      body: { updatedAt: beforeStats.updatedAt, changes: { HP: 0 } } })).status, 403);
    assert.equal((await send(statsPath, { cookie: cookieB, method: 'PATCH',
      body: { updatedAt: beforeStats.updatedAt, changes: { STR: 60 } } })).status, 403);
    await delay(10);
    assert.equal((await send(statsPath, { cookie: cookieB, method: 'PATCH',
      body: { updatedAt: beforeStats.updatedAt, changes: { HP: 0 } } })).status, 200);
    assert.equal((await send(statsPath, { cookie: cookieA, method: 'PATCH',
      body: { updatedAt: beforeStats.updatedAt, changes: { STR: 60 } } })).status, 409);
    const latestCharacter = await (await send(roomCharacterPath, { cookie: cookieA })).json();
    await delay(10);
    assert.equal((await send(statsPath, { cookie: cookieA, method: 'PATCH',
      body: { updatedAt: latestCharacter.updatedAt, changes: { STR: 60 } } })).status, 200);
    const storedCharacter = await (await send(`/api/v1/characters/${ownCharacter.id}`, { cookie: cookieB })).json();
    const storedData = normalizeRuleData(storedCharacter.ruleData);
    assert.equal(storedData.status.hp, 0);
    assert.equal(deriveSheet(storedData, storedCharacter.occupation).attributes.STR.current, 60);
    const beforeLibraryEdit = await (await send(`${base}/state`, { cookie: cookieB })).json();
    const rosterPlayer = beforeLibraryEdit.members.find((member) => member.userId === users[1].id);
    assert.equal(rosterPlayer.hp.current, 0);
    assert.equal(rosterPlayer.occupation, storedCharacter.occupation);
    assert.equal(rosterPlayer.san.current, storedData.status.san);
    assert.equal(rosterPlayer.characterPortraitUrl, '/api/uploads/test-pl.png');
    assert.equal(storedCharacter.inUseRoomCode, roomCode);
    const second = '/api/v1/rooms/' + secondRoomCode;
    assert.equal((await send(second + '/join', { cookie: cookieB, method: 'POST' })).status, 200);
    const selectAgain = () => send(second + '/character', {
      cookie: cookieB, method: 'PATCH', body: { characterId: ownCharacter.id },
    });
    assert.equal((await selectAgain()).status, 409);
    await delay(10);
    const librarySave = await send(`/api/v1/characters/${ownCharacter.id}`, { cookie: cookieB, method: 'PUT',
      body: { ...storedCharacter, name: '角色庫已更新' } });
    assert.equal(librarySave.status, 409);
    assert.equal((await librarySave.json()).error.code, 'character-in-use');
    const unchanged = await (await send(base + '/state', { cookie: cookieB })).json();
    assert.equal(unchanged.version, beforeLibraryEdit.version);
    assert.equal(unchanged.members.find((item) => item.userId === users[1].id).characterName, 'PL test');
    const scriptAssetResponse = await send(`${base}/assets`, { cookie: cookieA });
    assert.equal(scriptAssetResponse.status, 200);
    const scriptAssets = (await scriptAssetResponse.json()).filter((asset) => asset.uploaderId === null);
    assert.equal(scriptAssets.length, 6);
    const scriptBackground = scriptAssets.find((asset) => asset.name === '霧嶼候船室');
    assert.ok(scriptBackground);
    const scriptFile = `${base}/assets/${scriptBackground.id}/file`;
    assert.equal((await send(scriptFile, { cookie: cookieB })).status, 404);
    const selectScriptScene = await send(`${base}/scene`, {
      cookie: cookieA, method: 'PATCH', body: { action: 'background', assetId: scriptBackground.id },
    });
    assert.equal(selectScriptScene.status, 204);
    assert.equal((await (await send(`${base}/scene`, { cookie: cookieB })).json()).caption, scriptBackground.name);
    const sharedScriptFile = await fetch(origin + scriptFile, { headers: { cookie: cookieB }, redirect: 'manual' });
    assert.equal(sharedScriptFile.status, 302);
    assert.equal(sharedScriptFile.headers.get('location'), script.content.scenes.find((scene) => scene.name === scriptBackground.name).imageUrl);

    const image = new Blob([Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2uoAAAAASUVORK5CYII=', 'base64',
    )], { type: 'image/png' });
    const uploadBackground = (cookie) => {
      const form = new FormData();
      form.append('category', 'background');
      form.append('file', image, '測試背景.png');
      return fetch(origin + base + '/assets', { method: 'POST', headers: { cookie }, body: form });
    };
    await send(`${base}/settings`, { cookie: cookieA, method: 'PATCH', body: { settings: { disallowPlayerUploads: true } } });
    assert.equal((await uploadBackground(cookieB)).status, 403);
    const uploaded = await uploadBackground(cookieA);
    assert.equal(uploaded.status, 201, await uploaded.clone().text());
    const background = await uploaded.json();
    const filePath = `${base}/assets/${background.id}/file`;
    assert.equal((await send(filePath, { cookie: cookieD })).status, 403);
    assert.equal((await send(filePath, { cookie: cookieB })).status, 404);
    assert.equal((await send(`/api/uploads/.room-assets/${background.id}`, { cookie: cookieA })).status, 404);
    const changeScene = (cookie) => send(`${base}/scene`, {
      cookie, method: 'PATCH', body: { action: 'background', assetId: background.id, caption: '第七位乘客的場景' },
    });
    assert.equal((await changeScene(cookieB)).status, 403);
    const beforeScene = await (await send(`${base}/state`, { cookie: cookieB })).json();
    const sceneEvent = waitForRoomEvent(socketB, (item) => item.type === 'room.updated' && item.version > beforeScene.version);
    assert.equal((await changeScene(cookieA)).status, 204);
    await sceneEvent;
    const shownScene = await (await send(`${base}/scene`, { cookie: cookieB })).json();
    assert.equal(shownScene.backgroundAssetId, background.id);
    assert.equal(shownScene.caption, '第七位乘客的場景');
    assert.equal((await send(filePath, { cookie: cookieB })).status, 200);
    assert.equal((await send(`${base}/assets/${background.id}`, { cookie: cookieA, method: 'DELETE' })).status, 204);
    assert.equal((await send(filePath, { cookie: cookieB })).status, 404);
    const clearedScene = await (await send(`${base}/scene`, { cookie: cookieB })).json();
    assert.equal(clearedScene.backgroundAssetId, null);
    assert.equal((await send('/api/v1/auth/logout', { cookie: cookieA, method: 'POST' })).status, 204);
    assert.equal((await send('/api/v1/scripts', { cookie: cookieA })).status, 401);
    const afterLogout = await new Promise((resolve) => socketA.emit('preview.message', '登出後', resolve));
    assert.equal(afterLogout.code, 'forbidden');
    const gmSession = await login(users[0]);
    const ended = waitForRoomEvent(socketB, (event) => event.type === 'room.updated' && event.payload.status === 'ended');
    assert.equal((await send(base + '/disband', { cookie: gmSession, method: 'POST' })).status, 200);
    await ended;
    const released = await (await send('/api/v1/characters/' + ownCharacter.id, { cookie: cookieB })).json();
    assert.equal(released.inUseRoomCode, null);
    const saved = await send('/api/v1/characters/' + ownCharacter.id, { cookie: cookieB, method: 'PUT',
      body: { ...released, name: '角色庫已更新' } });
    assert.equal(saved.status, 200, await saved.clone().text());
    const beforeSelect = await (await send(second + '/state', { cookie: cookieD })).json();
    const libraryEvent = waitForRoomEvent(socketD, (item) => item.type === 'room.updated' && item.version > beforeSelect.version);
    assert.equal((await selectAgain()).status, 200);
    await libraryEvent;
    const afterLibraryEdit = await (await send(second + '/state', { cookie: cookieD })).json();
    assert.equal(afterLibraryEdit.members.find((item) => item.userId === users[1].id).characterName, '角色庫已更新');
  } finally {
    for (const socket of sockets) socket.disconnect();
    if (roomCode) await db.room.updateMany({ where: { roomCode }, data: { status: 'ended' } });
    if (secondRoomCode) await db.room.updateMany({ where: { roomCode: secondRoomCode }, data: { status: 'ended' } });
    if (publicRoomCode) await db.room.updateMany({ where: { roomCode: publicRoomCode }, data: { status: 'ended' } });
    if (laterRoomCode) await db.room.updateMany({ where: { roomCode: laterRoomCode }, data: { status: 'ended' } });
    if (expiredRoomCode) await db.room.updateMany({ where: { roomCode: expiredRoomCode }, data: { status: 'ended' } });
    await db.emailVerificationCode.deleteMany({ where: { email: registrationEmail } });
    for (const user of users) {
      await db.session.deleteMany({ where: { userId: user.id } });
      await db.user.update({ where: { id: user.id }, data: { deletedAt: new Date() } });
    }
    await db.$disconnect();
  }
});

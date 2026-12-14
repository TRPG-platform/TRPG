/* global process, fetch */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { URL } from 'node:url';
import bcrypt from 'bcryptjs';
import { db } from '../dist/db.js';

const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, '127.0.0.1');
assert.equal(database.pathname, '/takoyaki_integration_test');
const origin = process.env.ROOM_TEST_ORIGIN;
assert.equal(origin, 'http://127.0.0.1:5391');

test('chapter directories survive API saves and renaming; room backgrounds still include all chapters', async () => {
  let user;
  let player;
  let roomCode;
  let cookie;
  const call = async (path, method = 'GET', body) => {
    const response = await fetch(origin + path, { method,
      headers: { ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    assert.ok(response.ok, `${response.status}: ${await response.clone().text()}`);
    return response;
  };
  try {
    const password = 'ChapterTest123';
    user = await db.user.create({ data: { email: `chapters-${randomUUID()}@example.test`,
      displayName: 'Chapter test GM', passwordHash: await bcrypt.hash(password, 10) } });
    cookie = (await call('/api/v1/auth/login', 'POST', { email: user.email, password })).headers.get('set-cookie').split(';')[0];
    const fixture = JSON.parse(await readFile(new URL('../../tests/fixtures/seventh-passenger.json', import.meta.url), 'utf8'));
    const roots = new Map(fixture.content.scenes.filter(scene => !scene.parentId)
      .map((scene, index) => [scene.id, fixture.content.chapters[index % fixture.content.chapters.length].id]));
    fixture.content.scenes = fixture.content.scenes.map(scene => ({ ...scene, chapterId: roots.get(scene.parentId || scene.id) }));
    const script = await (await call('/api/v1/scripts', 'POST', fixture)).json();
    assert.deepEqual(script.content.scenes, fixture.content.scenes);
    const content = script.content;
    content.chapters[1].name = 'Renamed chapter';
    content.scenes.find(scene => scene.chapterId === content.chapters[1].id).notes = 'Only chapter two changed';
    await call(`/api/v1/scripts/${script.id}`, 'PATCH', { content });
    const reloaded = await (await call(`/api/v1/scripts/${script.id}`)).json();
    assert.deepEqual(reloaded.content, content);
    const invalid = { ...content, scenes: content.scenes.map((scene, index) => index === 0 ? { ...scene, chapterId: 'missing' } : scene) };
    const denied = await fetch(origin + `/api/v1/scripts/${script.id}`, { method: 'PATCH',
      headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ content: invalid }) });
    assert.equal(denied.status, 400);
    assert.deepEqual((await (await call(`/api/v1/scripts/${script.id}`)).json()).content, content);
    const room = await (await call('/api/v1/rooms', 'POST', { scriptId: script.id, ruleSystem: 'CoC 7e', maxPlayers: 2 })).json();
    roomCode = room.roomCode;
    const assets = await (await call(`/api/v1/rooms/${roomCode}/assets`)).json();
    assert.equal(assets.filter(asset => asset.uploaderId === null).length, roots.size);
    player = await db.user.create({ data: { email: `opening-${randomUUID()}@example.test`,
      displayName: 'Opening PL', passwordHash: await bcrypt.hash(password, 10) } });
    const gmCookie = cookie;
    cookie = undefined;
    cookie = (await call('/api/v1/auth/login', 'POST', { email: player.email, password })).headers.get('set-cookie').split(';')[0];
    await call(`/api/v1/rooms/${roomCode}/join`, 'POST');
    const character = await (await call('/api/v1/characters', 'POST', { name: 'Opening PL' })).json();
    await call(`/api/v1/rooms/${roomCode}/character`, 'PATCH', { characterId: character.id });
    await call(`/api/v1/rooms/${roomCode}/ready`, 'PATCH', { isReady: true });
    const playerCookie = cookie;
    cookie = gmCookie;
    await call(`/api/v1/rooms/${roomCode}/start`, 'POST');
    const opening = await (await call(`/api/v1/rooms/${roomCode}/scene`)).json();
    assert.equal(opening.backgroundAssetId, assets[0].id);
    cookie = playerCookie;
    assert.deepEqual(await (await call(`/api/v1/rooms/${roomCode}/scene`)).json(), opening);
    const file = await fetch(origin + `/api/v1/rooms/${roomCode}/assets/${opening.backgroundAssetId}/file`, { headers: { cookie }, redirect: 'manual' });
    assert.equal(file.status, 302);
    assert.deepEqual(await (await call(`/api/v1/rooms/${roomCode}/scene`)).json(), opening);
  } finally {
    if (roomCode) await db.room.updateMany({ where: { roomCode }, data: { status: 'ended' } });
    for (const account of [user, player].filter(Boolean)) {
      await db.session.deleteMany({ where: { userId: account.id } });
      await db.user.update({ where: { id: account.id }, data: { deletedAt: new Date() } });
    }
    await db.$disconnect();
  }
});

/* global process, fetch, structuredClone */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from '../dist/db.js';

const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, '127.0.0.1');
assert.equal(database.pathname, '/takoyaki_integration_test');
const origin = process.env.ROOM_TEST_ORIGIN;
assert.equal(origin, 'http://127.0.0.1:5391');

test('script images survive save/reload, reach the selected room, and favorites survive login', async () => {
  const password = 'ScriptAcceptance123';
  const users = [];
  const uploaded = [];
  let roomCode;
  const send = (path, cookie, method = 'GET', body) => fetch(origin + path, {
    method, headers: { ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = async response => {
    assert.ok(response.ok, `${response.status}: ${await response.clone().text()}`);
    return response.json();
  };
  const login = async user => {
    const response = await send('/api/v1/auth/login', null, 'POST', { email: user.email, password });
    assert.equal(response.status, 200);
    return response.headers.get('set-cookie').split(';')[0];
  };
  try {
    for (const role of ['gm', 'pl']) users.push(await db.user.create({ data: {
      email: `script-${randomUUID()}@example.test`, displayName: role,
      passwordHash: await bcrypt.hash(password, 10),
    } }));
    let gm = await login(users[0]);
    const pl = await login(users[1]);
    const fixture = JSON.parse(await readFile(new URL('../../tests/fixtures/seventh-passenger.json', import.meta.url), 'utf8'));
    const script = await json(await send('/api/v1/scripts', gm, 'POST', fixture));
    const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2uoAAAAASUVORK5CYII=', 'base64');
    for (let i = 0; i < 2; i++) {
      const response = await fetch(origin + '/api/v1/scripts/images/entry', {
        method: 'POST', headers: { cookie: gm, 'content-type': 'application/octet-stream' }, body: bytes,
      });
      uploaded.push((await json(response)).url);
    }
    const content = structuredClone(script.content);
    const scene = content.scenes.find(item => !item.parentId);
    scene.imageUrl = uploaded[0];
    content.npcs[0].imageUrl = uploaded[1];
    await json(await send(`/api/v1/scripts/${script.id}`, gm, 'PATCH', { content }));
    const reloaded = await json(await send(`/api/v1/scripts/${script.id}`, gm));
    assert.equal(reloaded.content.scenes.find(item => item.id === scene.id).imageUrl, uploaded[0]);
    assert.equal(reloaded.content.npcs[0].imageUrl, uploaded[1]);
    for (const url of uploaded) {
      assert.deepEqual(Buffer.from(await (await send(url, gm)).arrayBuffer()), bytes);
      assert.equal((await send(url, pl)).status, 404);
    }
    assert.equal((await send(`/api/v1/scripts/${script.id}/favorite`, gm, 'PUT')).status, 204);
    assert.equal((await send('/api/v1/auth/logout', gm, 'POST')).status, 204);
    assert.equal((await send('/api/v1/scripts/favorites', gm)).status, 401);
    gm = await login(users[0]);
    assert.ok((await json(await send('/api/v1/scripts/favorites', gm))).ids.includes(script.id));
    const room = await json(await send('/api/v1/rooms', gm, 'POST', {
      scriptId: script.id, ruleSystem: 'CoC 7e', maxPlayers: 2,
    }));
    roomCode = room.roomCode;
    const base = `/api/v1/rooms/${roomCode}`;
    assert.equal((await send(`${base}/join`, pl, 'POST')).status, 200);
    const assets = await json(await send(`${base}/assets`, gm));
    const background = assets.find(item => item.name === scene.name);
    assert.ok(background);
    const file = `${base}/assets/${background.id}/file`;
    assert.deepEqual(Buffer.from(await (await send(file, gm)).arrayBuffer()), bytes);
    assert.equal((await send(file, pl)).status, 404);
    assert.equal((await send(`${base}/scene`, gm, 'PATCH', { action: 'background', assetId: background.id })).status, 204);
    assert.deepEqual(Buffer.from(await (await send(file, pl)).arrayBuffer()), bytes);
    assert.equal((await json(await send(`${base}/scene`, pl))).backgroundAssetId, background.id);
    const speakers = await json(await send(`${base}/messages/speakers`, gm));
    assert.equal(speakers.find(item => item.id === content.npcs[0].id).imageUrl, uploaded[1]);
  } finally {
    if (roomCode) await db.room.updateMany({ where: { roomCode }, data: { status: 'ended' } });
    for (const user of users) {
      await db.session.deleteMany({ where: { userId: user.id } });
      await db.user.update({ where: { id: user.id }, data: { deletedAt: new Date() } });
    }
    if (users[0]) for (const url of uploaded) {
      const owner = createHash('sha256').update(users[0].id).digest('hex');
      await unlink(new URL(`../uploads/script-images/${owner}/${url.split('/').pop()}`, import.meta.url)).catch(() => {});
    }
    await db.$disconnect();
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { io as connect } from 'socket.io-client';
import { attachRealtime, publishDice, publishMessage, publishRoomChange } from '../dist/realtime/socket.js';

test('同房傳送、跨房隔離、拒絕非成員並在登出後中止連線', async () => {
  const hash = (value) => createHash('sha256').update(value).digest('hex');
  const identities = new Map(['a', 'b', 'c', 'gm', 'outsider'].map((value) => [hash(value), value]));
  const rooms = new Map([['AAAAAA', 'room-a'], ['BBBBBB', 'room-b']]);
  const members = new Map([['room-a', new Set(['a', 'b', 'gm'])], ['room-b', new Set(['c'])]]);
  const db = {
    session: { findFirst: async ({ where }) => {
      const userId = identities.get(where.tokenHash);
      return userId ? { userId } : null;
    } },
    room: { findFirst: async ({ where }) => rooms.has(where.roomCode)
      ? { id: rooms.get(where.roomCode), roomCode: where.roomCode, status: 'playing', version: 7 } : null },
    roomMember: { findUnique: async ({ where }) => members.get(where.roomId_userId.roomId)
      ?.has(where.roomId_userId.userId) ? { userId: where.roomId_userId.userId } : null },
  };
  const server = createServer();
  const io = attachRealtime(server, db);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  const sockets = [];
  const make = (token, roomCode) => {
    const socket = connect(url, { auth: { roomCode }, extraHeaders: { cookie: `sid=${token}` },
      reconnection: false, forceNew: true });
    sockets.push(socket);
    return socket;
  };
  try {
    const a = make('a', 'AAAAAA'), b = make('b', 'AAAAAA'), c = make('c', 'BBBBBB');
    const gm = make('gm', 'AAAAAA');
    await Promise.all([once(a, 'connect'), once(b, 'connect'), once(c, 'connect'), once(gm, 'connect')]);
    const outsider = make('outsider', 'AAAAAA');
    const [error] = await once(outsider, 'connect_error');
    assert.equal(error.message, 'forbidden');
    let leaked = false;
    c.on('room.event', () => { leaked = true; });
    const received = once(b, 'room.event');
    const ack = await new Promise((resolve) => a.emit('preview.message', 'hello', resolve));
    const [event] = await received;
    assert.equal(ack.ok, true);
    assert.equal(event.payload.text, 'hello');
    assert.equal(event.payload.senderId, 'a');
    await delay(150);
    assert.equal(leaked, false);
    let gmReceivedWhisper = false;
    gm.on('room.event', (item) => { if (item.type === 'message.created') gmReceivedWhisper = true; });
    const incomingWhisper = once(b, 'room.event');
    await publishMessage(io, db, 'message.created', {
      id: 'message', roomId: 'room-a', senderId: 'a', recipientId: 'b', channel: 'whisper',
      body: 'private', createdAt: new Date().toISOString(), editedAt: null, deleted: false,
    });
    const [whisper] = await incomingWhisper;
    assert.equal(whisper.payload.body, 'private');
    await delay(150);
    assert.equal(gmReceivedWhisper, false);
    const gmRoll = once(gm, 'room.event');
    const otherRoll = once(b, 'room.event');
    await publishDice(io, db, 'room-a', (userId) => ({
      id: 'roll', roomId: 'room-a', rollerId: 'a', isHidden: true,
      total: userId === 'a' || userId === 'gm' ? 5 : null,
    }));
    assert.equal((await gmRoll)[0].payload.total, 5);
    assert.equal((await otherRoll)[0].payload.total, null);
    const roomUpdate = once(b, 'room.event');
    await publishRoomChange(io, db, 'AAAAAA');
    const [change] = await roomUpdate;
    assert.equal(change.type, 'room.updated');
    assert.equal(change.version, 7);
    assert.equal(change.payload.status, 'playing');
    // 被 GM 踢除的人斷線前先收到原因；其他人只收到更新，自己離開的人不會收到
    const bEvents = [], gmEvents = [];
    b.on('room.event', (item) => bEvents.push(item.type));
    gm.on('room.event', (item) => gmEvents.push(item.type));
    members.get('room-a').delete('b');
    const kicked = once(b, 'disconnect');
    await publishRoomChange(io, db, 'AAAAAA', 'b');
    await kicked;
    await delay(50);
    assert.deepEqual(bEvents, ['room.kicked']);
    assert.deepEqual(gmEvents, ['room.updated']);
    members.get('room-a').delete('gm');
    const left = once(gm, 'disconnect');
    await publishRoomChange(io, db, 'AAAAAA');
    await left;
    assert.deepEqual(gmEvents, ['room.updated']);
    identities.delete(hash('a'));
    const denied = await new Promise((resolve) => a.emit('preview.message', 'after logout', resolve));
    assert.deepEqual(denied, { ok: false, code: 'forbidden' });
  } finally {
    for (const socket of sockets) socket.disconnect();
    await new Promise((resolve) => io.close(resolve));
  }
});

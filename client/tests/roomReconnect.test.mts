import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { subscribeRoomState, type RoomStateSnapshot } from '../src/data/roomState';

const CODE = 'ABC234';
const snapshot = (version: number, status: 'playing' | 'ended') =>
  ({ version, room: { roomCode: CODE, status }, members: [] }) as unknown as RoomStateSnapshot;

/** 真的開一個 Socket.IO 伺服器，房間狀態由 current 決定 */
async function setup(t: { after: (fn: () => Promise<void>) => void }) {
  const http = createServer();
  const io = new Server(http);
  const server = { current: snapshot(1, 'playing'), isRejecting: false };
  io.use((_socket, next) => next(server.isRejecting ? new Error('forbidden') : undefined));
  await new Promise<void>((resolve) => { http.listen(0, '127.0.0.1', resolve); });
  const host = `127.0.0.1:${(http.address() as AddressInfo).port}`;
  const originalFetch = globalThis.fetch;
  const originalLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', {
    configurable: true, value: { protocol: 'http:', host, hostname: '127.0.0.1', port: host.split(':')[1] },
  });
  globalThis.fetch = async () => Response.json(server.current);
  const states: RoomStateSnapshot[] = [];
  const statuses: string[] = [];
  const unsubscribe = subscribeRoomState(CODE, (next) => states.push(next), (status) => statuses.push(status));
  t.after(async () => {
    unsubscribe();
    globalThis.fetch = originalFetch;
    if (originalLocation) Object.defineProperty(globalThis, 'location', originalLocation);
    else Reflect.deleteProperty(globalThis, 'location');
    await io.close();
  });
  /** 切斷底層連線（不是伺服器主動請客戶端離開），客戶端會自動重連 */
  const dropConnections = () => { for (const socket of io.sockets.sockets.values()) socket.conn.close(); };
  return { server, states, statuses, dropConnections, io };
}

async function waitFor(check: () => boolean, what: string) {
  const deadline = Date.now() + 8000;
  while (!check()) {
    if (Date.now() > deadline) assert.fail(`等不到：${what}`);
    await new Promise((resolve) => { setTimeout(resolve, 20); });
  }
}

test('斷線後重連會重新讀取房間的最新狀態', async (t) => {
  const { server, states, statuses, dropConnections } = await setup(t);
  await waitFor(() => statuses.at(-1) === 'connected', '第一次連線');
  server.current = snapshot(5, 'playing');
  dropConnections();
  await waitFor(() => states.at(-1)?.version === 5, '重連後的新狀態');
  assert.ok(statuses.includes('disconnected'));
  assert.equal(statuses.at(-1), 'connected');
});

test('斷線期間房間結束時，重連被拒後顯示已結束，不停在連線錯誤', async (t) => {
  const { server, states, statuses, dropConnections } = await setup(t);
  await waitFor(() => statuses.at(-1) === 'connected', '第一次連線');
  server.current = snapshot(6, 'ended');
  server.isRejecting = true;
  dropConnections();
  await waitFor(() => statuses.at(-1) === 'ended', '已結束狀態');
  assert.equal(states.at(-1)?.room.status, 'ended');
});

test('重連被拒但房間還沒結束時，維持連線錯誤且不更新狀態', async (t) => {
  const { server, states, statuses, dropConnections } = await setup(t);
  await waitFor(() => statuses.at(-1) === 'connected', '第一次連線');
  const version = states.at(-1)?.version;
  server.current = snapshot(9, 'playing');
  server.isRejecting = true;
  dropConnections();
  await waitFor(() => statuses.at(-1) === 'error', '連線錯誤');
  await new Promise((resolve) => { setTimeout(resolve, 200); });
  assert.equal(statuses.at(-1), 'error');
  // 測試站有在線狀態：斷線時會重送同一版狀態清掉在線名單，所以比對版本而不是次數
  assert.notEqual(version, 9);
  assert.ok(states.every((state) => state.version === version));
});


test('GM 結束通知會同步送達兩個 PL，且停止房間連線', async (t) => {
  const { io, statuses } = await setup(t);
  const plStatuses: string[][] = [[], []];
  const unsubscribe = plStatuses.map((statuses) => subscribeRoomState(CODE, () => {}, (status) => statuses.push(status)));
  t.after(() => { unsubscribe.forEach((stop) => stop()); });
  await waitFor(() => [statuses, ...plStatuses].every((list) => list.at(-1) === 'connected'), '三個身分連線');
  io.emit('room.event', { type: 'room.updated', payload: { status: 'ended' } });
  await waitFor(() => [statuses, ...plStatuses].every((list) => list.at(-1) === 'ended'), 'GM 與兩個 PL 收到結束通知');
  await waitFor(() => io.sockets.sockets.size === 0, '結束後停止房間訂閱');
});

test('收到結束通知後，先前尚未完成的讀取錯誤不能覆蓋結束狀態', async (t) => {
  const { io, statuses } = await setup(t);
  await waitFor(() => statuses.at(-1) === 'connected', '第一次連線');
  let rejectPending: (error: Error) => void = () => {};
  let requested = false;
  globalThis.fetch = () => new Promise<Response>((_resolve, reject) => {
    requested = true;
    rejectPending = reject;
  });
  io.emit('room.event', { type: 'room.updated' });
  await waitFor(() => requested, '狀態讀取開始');
  io.emit('room.event', { type: 'room.updated', payload: { status: 'ended' } });
  await waitFor(() => statuses.at(-1) === 'ended', '已結束通知');
  rejectPending(new Error('讀取失敗'));
  await new Promise((resolve) => { setTimeout(resolve, 20); });
  assert.equal(statuses.at(-1), 'ended');
});

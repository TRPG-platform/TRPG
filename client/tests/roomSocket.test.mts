import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { joinRoomSocket, RESYNC_HIDDEN_MS } from '../src/data/roomSocket';
import { subscribeRoomState } from '../src/data/roomState';
import { insertMessage, type ChatHistory } from '../src/features/game-room/chatHistory';
import { mergeRoomDice, type RoomDiceDisplay } from '../src/data/roomDice';

async function waitFor(check: () => boolean, what: string) {
  const deadline = Date.now() + 8000;
  while (!check()) {
    if (Date.now() > deadline) assert.fail(`等不到：${what}`);
    await new Promise((resolve) => { setTimeout(resolve, 20); });
  }
}

/** 真的開一個 Socket.IO 伺服器，數有幾條連線 */
async function setup(t: { after: (fn: () => Promise<void>) => void }) {
  const http = createServer();
  const io = new Server(http);
  await new Promise<void>((resolve) => { http.listen(0, '127.0.0.1', resolve); });
  const host = `127.0.0.1:${(http.address() as AddressInfo).port}`;
  const originalFetch = globalThis.fetch;
  const originalLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', {
    configurable: true, value: { protocol: 'http:', host, hostname: '127.0.0.1', port: host.split(':')[1] },
  });
  globalThis.fetch = async () => Response.json({ version: 1, room: { roomCode: 'ABC234', status: 'playing' }, members: [] });
  t.after(async () => {
    globalThis.fetch = originalFetch;
    if (originalLocation) Object.defineProperty(globalThis, 'location', originalLocation);
    else Reflect.deleteProperty(globalThis, 'location');
    await io.close();
  });
  return io;
}

test('同一個房號的房間狀態、聊天、擲骰共用一條連線，最後一個離開才斷線（#259）', async (t) => {
  const io = await setup(t);
  const statuses: string[] = [];
  const stopState = subscribeRoomState('ABC234', () => {}, (status) => statuses.push(status));
  const chat = joinRoomSocket('ABC234');
  const chatEvents: unknown[] = [];
  chat.on('room.event', (event) => chatEvents.push(event));
  await waitFor(() => statuses.at(-1) === 'connected', '房間狀態連上');
  // 晚加入的訂閱者也會收到 connect，才能讀取最新資料
  const dice = joinRoomSocket('ABC234');
  let diceConnected = false;
  dice.on('connect', () => { diceConnected = true; });
  await waitFor(() => diceConnected, '擲骰收到 connect');
  assert.equal(io.sockets.sockets.size, 1, '三個地方只開一條連線');

  io.emit('room.event', { type: 'message.created' });
  await waitFor(() => chatEvents.length === 1, '聊天收到事件');

  // 擲骰先離開：它的訂閱取消，連線還在
  dice.release();
  stopState();
  await new Promise((resolve) => { setTimeout(resolve, 100); });
  assert.equal(io.sockets.sockets.size, 1, '還有人在用，不斷線');
  chat.release();
  await waitFor(() => io.sockets.sockets.size === 0, '最後一個離開後斷線');

  // 之後再進來會開新的連線
  const again = joinRoomSocket('ABC234');
  await waitFor(() => io.sockets.sockets.size === 1, '重新進房連線');
  again.release();
  await waitFor(() => io.sockets.sockets.size === 0, '再次離開');
});

test('不同房號各自一條連線', async (t) => {
  const io = await setup(t);
  const a = joinRoomSocket('AAA111');
  const b = joinRoomSocket('BBB222');
  await waitFor(() => io.sockets.sockets.size === 2, '兩個房間各一條');
  a.release();
  b.release();
  await waitFor(() => io.sockets.sockets.size === 0, '都離開');
});

/** 假的瀏覽器：可以發出 online、切換分頁是否可見 */
function fakeBrowser(t: { after: (fn: () => void) => void }) {
  const win = new EventTarget();
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
  const g = globalThis as Record<string, unknown>;
  const saved = { add: g.addEventListener, remove: g.removeEventListener, document: g.document };
  g.addEventListener = win.addEventListener.bind(win);
  g.removeEventListener = win.removeEventListener.bind(win);
  g.document = page;
  t.after(() => { g.addEventListener = saved.add; g.removeEventListener = saved.remove; g.document = saved.document; });
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  return {
    online: () => win.dispatchEvent(new Event('online')),
    hide: () => { page.visibilityState = 'hidden'; page.dispatchEvent(new Event('visibilitychange')); },
    show: () => { page.visibilityState = 'visible'; page.dispatchEvent(new Event('visibilitychange')); },
    wait: (ms: number) => { now += ms; },
    listeners: win,
  };
}

test('網路恢復、分頁隱藏一陣子再切回時補抓；快速切換、沒連上、離開後都不補抓', async (t) => {
  const io = await setup(t);
  const browser = fakeBrowser(t);
  const chat = joinRoomSocket('RSY234');
  const dice = joinRoomSocket('RSY234');
  let chatResyncs = 0;
  let diceResyncs = 0;
  let connected = false;
  chat.on('resync', () => { chatResyncs += 1; });
  dice.on('resync', () => { diceResyncs += 1; });
  chat.on('connect', () => { connected = true; });

  browser.online();
  assert.equal(chatResyncs, 0, '還沒連上：等 connect 讀取就好');
  await waitFor(() => connected, '連上');

  browser.online();
  assert.deepEqual([chatResyncs, diceResyncs], [1, 1], '網路恢復：聊天和擲骰各補抓一次');

  browser.hide();
  browser.wait(RESYNC_HIDDEN_MS - 1);
  browser.show();
  assert.equal(chatResyncs, 1, '只是快速切換分頁：不補抓');

  browser.hide();
  browser.wait(RESYNC_HIDDEN_MS);
  browser.show();
  assert.deepEqual([chatResyncs, diceResyncs], [2, 2], '隱藏 5 秒以上再切回：補抓');

  dice.release();
  browser.online();
  assert.deepEqual([chatResyncs, diceResyncs], [3, 2], '離開的訂閱者不再收到');

  chat.release();
  await waitFor(() => io.sockets.sockets.size === 0, '最後一個離開後斷線');
  browser.online();
  assert.equal(chatResyncs, 3, '全部離開後不再監聽');
});

interface Item { id: string; createdAt: string; body: string }
const item = (n: number, body = `訊息${n}`): Item => ({
  id: String(n).padStart(4, '0'), createdAt: new Date(Date.UTC(2026, 11, 18) + n * 1000).toISOString(), body,
});
const ids = (history: ChatHistory<Item>) => history.items.map(({ id }) => Number(id));

test('新訊息直接放進紀錄：照時間排序、同一則不重複、還沒載入的範圍不放', () => {
  const base: ChatHistory<Item> = { items: [item(10), item(11), item(13)], hasOlder: true };
  assert.deepEqual(ids(insertMessage(base, item(14))), [10, 11, 13, 14], '最新的放最後');
  assert.deepEqual(ids(insertMessage(base, item(12))), [10, 11, 12, 13], '晚到的插到正確位置');
  const replaced = insertMessage(base, item(13, '改過'));
  assert.deepEqual(ids(replaced), [10, 11, 13], '同一則（推送和自己送出的回應都到）只留一則');
  assert.equal(replaced.items[2].body, '改過');
  assert.equal(insertMessage(base, item(5)), base, '比畫面上最舊的還舊，而且前面還有沒載入的：不放');
  assert.deepEqual(ids(insertMessage({ items: [item(10)], hasOlder: false }, item(5))), [5, 10], '前面已經沒有訊息了就放');
  assert.deepEqual(ids(insertMessage({ items: [], hasOlder: false }, item(1))), [1]);
});

const roll = (n: number, extra: Partial<RoomDiceDisplay> = {}): RoomDiceDisplay => ({
  id: `roll-${String(n).padStart(3, '0')}`, rollerId: 'p1', expression: '1D100', total: n, diceValues: [n],
  skillName: null, target: null, resultLabel: null, detail: null, isHidden: false,
  createdAt: new Date(Date.UTC(2026, 11, 18) + Math.floor(n / 2) * 1000).toISOString(), ...extra,
});

test('推送的擲骰直接放進紀錄：新的在前、同一筆不重複', () => {
  const rows = [roll(4), roll(2)];
  const merged = mergeRoomDice(rows, [roll(6), roll(5), roll(4, { total: 99 })]);
  assert.deepEqual(merged.map((item) => item.total), [6, 5, 99, 2]);
  assert.deepEqual(mergeRoomDice(rows, []).map((item) => item.id), rows.map((item) => item.id));
  assert.notEqual(mergeRoomDice(rows, []), rows, '回傳新的陣列，不改原本的');
  // 同一秒的兩筆（批次擲骰）照 id 排
  assert.deepEqual(mergeRoomDice([], [roll(2), roll(3)]).map((item) => item.total), [3, 2]);
});

import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { clearNpcImages, loadNpcImage } from '../src/features/game-room/npcImages';

const originalFetch = globalThis.fetch;
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
let requests: string[] = [];
let revoked: string[] = [];

/** 依序回傳準備好的結果；'斷線' 代表連不上 */
function answer(...results: (number | '斷線' | '轉址')[]) {
  globalThis.fetch = async (input) => {
    requests.push(String(input));
    const result = results.length > 1 ? results.shift()! : results[0]!;
    if (result === '斷線') throw new TypeError('Failed to fetch');
    if (result === '轉址') return { type: 'opaqueredirect', ok: false, status: 0 } as Response;
    return new Response('圖片', { status: result });
  };
}

beforeEach(() => {
  requests = [];
  revoked = [];
  let count = 0;
  URL.createObjectURL = () => `blob:${count += 1}`;
  URL.revokeObjectURL = (url) => { revoked.push(url); };
});
afterEach(async () => {
  clearNpcImages();
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  globalThis.fetch = originalFetch;
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

const librarian = (messageId = 'm1') => ({ code: 'A7F3K9', npcId: 'librarian', messageId });

test('同一位 NPC 只下載一次：頭像、立繪和之後的發言共用', async () => {
  answer(200);
  const urls = await Promise.all([loadNpcImage(librarian()), loadNpcImage(librarian()), loadNpcImage(librarian('m2'))]);
  assert.deepEqual(urls, ['blob:1', 'blob:1', 'blob:1']);
  assert.deepEqual(requests, ['/api/v1/rooms/A7F3K9/messages/m1/speaker-image']);
});

test('不同 NPC、不同房間各自下載', async () => {
  answer(200);
  await loadNpcImage(librarian());
  await loadNpcImage({ ...librarian(), npcId: 'elder' });
  await loadNpcImage({ ...librarian(), code: 'B2C4D6' });
  assert.equal(requests.length, 3);
});

test('斷線或伺服器忙碌時自動再試，成功後照常顯示', async () => {
  answer('斷線', 502, 200);
  assert.equal(await loadNpcImage(librarian(), [0, 0, 0]), 'blob:1');
  assert.equal(requests.length, 3);
});

test('一直讀不到就停止；下一次發言會重新讀取', async () => {
  answer('斷線');
  assert.equal(await loadNpcImage(librarian(), [0, 0]), null);
  assert.equal(requests.length, 3);
  answer(200);
  assert.equal(await loadNpcImage(librarian('m2')), 'blob:1');
});

test('NPC 沒有圖片時不重試', async () => {
  answer(404);
  assert.equal(await loadNpcImage(librarian(), [0, 0]), null);
  assert.equal(requests.length, 1);
});

test('外部網站的圖片直接用原本的網址', async () => {
  answer('轉址');
  assert.equal(await loadNpcImage(librarian()), '/api/v1/rooms/A7F3K9/messages/m1/speaker-image');
});

test('離開遊戲房後釋放圖片，再進來重新下載', async () => {
  answer(200);
  await loadNpcImage(librarian());
  clearNpcImages();
  await loadNpcImage(librarian());
  assert.deepEqual(revoked, ['blob:1']);
  assert.equal(requests.length, 2);
});

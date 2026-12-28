import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listRoomMessages, sendRoomMessage } from '../src/data/roomMessages';

test('私訊只指定對話雙方，並顯示伺服器拒絕原因', async () => {
  const original = globalThis.fetch;
  const calls: { path: string; body?: string }[] = [];
  globalThis.fetch = async (input, init) => {
    calls.push({ path: String(input), body: typeof init?.body === 'string' ? init.body : undefined });
    if (init?.method === 'POST') {
      return Response.json({ error: { message: '密語已關閉' } }, { status: 403 });
    }
    return Response.json([]);
  };
  try {
    await listRoomMessages('ABC123', 'whisper', 'user-one', 'user-two');
    const url = new URL(calls[0].path, 'http://localhost');
    assert.equal(url.searchParams.get('channel'), 'whisper');
    assert.equal(url.searchParams.get('participants'), 'user-one,user-two');
    await assert.rejects(sendRoomMessage('ABC123', 'whisper', 'hello', 'user-two'), /密語已關閉/);
    assert.deepEqual(JSON.parse(calls[1].body ?? ''), { channel: 'whisper', body: 'hello', recipientId: 'user-two' });
  } finally {
    globalThis.fetch = original;
  }
});

test('連不上伺服器時顯示中文說明，不直接顯示瀏覽器的 Failed to fetch', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(sendRoomMessage('ABC123', 'main', '哈囉'), { message: '無法連線至伺服器，請檢查網路後再試。' });
  await assert.rejects(listRoomMessages('ABC123', 'main', 'u1'), { message: '無法連線至伺服器，請檢查網路後再試。' });
});

test('主動取消讀取時，保留原本的取消錯誤', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => { throw new DOMException('aborted', 'AbortError'); };
  await assert.rejects(listRoomMessages('ABC123', 'main', 'u1'), { name: 'AbortError' });
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPersonalNote, savePersonalNote } from '../src/data/roomNotes';

test('備忘錄只對目前登入者讀寫，失敗時不假裝成功', async () => {
  const original = globalThis.fetch;
  const calls: { path: string; body?: string }[] = [];
  globalThis.fetch = async (input, init) => {
    calls.push({ path: String(input), body: typeof init?.body === 'string' ? init.body : undefined });
    if (init?.method === 'PUT') return Response.json({ error: { message: '儲存失敗' } }, { status: 500 });
    return Response.json({ content: '我的筆記', updatedAt: null });
  };
  try {
    assert.equal((await loadPersonalNote('ABC123')).content, '我的筆記');
    await assert.rejects(savePersonalNote('ABC123', '更新'), /儲存失敗/);
    assert.equal(calls[0].path, '/api/v1/rooms/ABC123/notes/me');
    assert.equal(calls[1].path, calls[0].path);
    assert.deepEqual(JSON.parse(calls[1].body ?? ''), { content: '更新' });
  } finally { globalThis.fetch = original; }
});

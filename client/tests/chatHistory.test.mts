import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyChange, loadLatest, mergeLatest, prependOlder, type ChatHistory } from '../src/features/game-room/chatHistory';

interface Item { id: string; createdAt: string; body: string }
const item = (n: number, body = `訊息${n}`): Item => ({
  id: String(n).padStart(4, '0'), createdAt: new Date(Date.UTC(2026, 11, 16) + n * 1000).toISOString(), body,
});
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => item(from + index));
const numbers = (history: ChatHistory<Item>) => history.items.map(({ id }) => Number(id));

/** 模擬後端：一次最多 50 則，由舊到新 */
function server(all: Item[]) {
  const calls: (string | undefined)[] = [];
  return {
    calls,
    loadPage: async (before?: string) => {
      calls.push(before);
      const end = before === undefined ? all.length : all.findIndex(({ id }) => id >= before);
      return all.slice(Math.max(0, end - 50), end);
    },
  };
}

test('120 則訊息：先顯示最新 50 則，往前讀兩次看到全部', async () => {
  const { loadPage } = server(range(1, 120));
  let history = await loadLatest(loadPage, [], false);
  assert.deepEqual([numbers(history)[0], history.items.length, history.hasOlder], [71, 50, true]);
  history = prependOlder(history, await loadPage(history.items[0].id));
  assert.deepEqual([numbers(history)[0], history.items.length, history.hasOlder], [21, 100, true]);
  history = prependOlder(history, await loadPage(history.items[0].id));
  assert.deepEqual(numbers(history), range(1, 120).map(({ id }) => Number(id)));
  assert.equal(history.hasOlder, false);
});

test('剛好 50 則時，再往前讀一次就知道沒有了', async () => {
  const { loadPage } = server(range(1, 50));
  const history = await loadLatest(loadPage, [], false);
  assert.equal(history.hasOlder, true);
  const all = prependOlder(history, await loadPage(history.items[0].id));
  assert.deepEqual([all.items.length, all.hasOlder], [50, false]);
});

test('有新訊息時保留已經載入的舊訊息，不重複也不漏', async () => {
  const loaded = { items: range(21, 120), hasOlder: true };
  const { loadPage, calls } = server(range(1, 121));
  const merged = mergeLatest(loaded, await loadLatest(loadPage, loaded.items, false));
  assert.deepEqual(numbers(merged), range(21, 121).map(({ id }) => Number(id)));
  assert.equal(merged.hasOlder, true);
  assert.equal(calls.length, 1);
});

test('斷線期間超過 50 則新訊息，會補齊中間的訊息', async () => {
  const loaded = { items: range(1, 60), hasOlder: false };
  const { loadPage } = server(range(1, 200));
  const merged = mergeLatest(loaded, await loadLatest(loadPage, loaded.items, false));
  assert.deepEqual(numbers(merged), range(1, 200).map(({ id }) => Number(id)));
});

test('重新連線後，斷線期間被改過和刪掉的舊訊息會更新', async () => {
  const loaded = { items: range(21, 120), hasOlder: true };
  const now = range(1, 120).filter(({ id }) => id !== '0040').map((entry) => (entry.id === '0045' ? { ...entry, body: '改過' } : entry));
  const merged = mergeLatest(loaded, await loadLatest(server(now).loadPage, loaded.items, true));
  const visible = merged.items.filter(({ id }) => Number(id) >= 21);
  assert.equal(visible.length, 99);
  assert.equal(visible.find(({ id }) => id === '0045')?.body, '改過');
});

test('編輯、刪除已經載入的舊訊息；不在畫面上的訊息不影響', () => {
  const history = { items: range(1, 100), hasOlder: false };
  const edited = applyChange(history, 'message.updated', { id: '0003', body: '改過' });
  assert.equal(edited.items[2].body, '改過');
  const deleted = applyChange(edited, 'message.deleted', { id: '0003', body: '' });
  assert.equal(deleted.items.length, 99);
  assert.equal(applyChange(history, 'message.deleted', { id: '9999' }), history);
  assert.equal(applyChange(history, 'message.created', { id: '0003' }), history);
});

test('同一毫秒的訊息用 id 排序', () => {
  const same = (id: string): Item => ({ ...item(1), id });
  const merged = prependOlder({ items: [same('b'), same('c')], hasOlder: true }, [same('a'), same('b')]);
  assert.deepEqual(merged.items.map(({ id }) => id), ['a', 'b', 'c']);
});

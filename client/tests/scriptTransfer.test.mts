import test from 'node:test';
import assert from 'node:assert/strict';
import { importScriptFile, createScriptShare, revokeScriptShare, readScriptShare, importScriptShare } from '../src/data/scriptTransfer';

test('劇本檔用二進位傳送，分享與接收採用各自 API；取消／不合法檔案不送出', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const calls: { path: string; init?: RequestInit }[] = [];
  globalThis.fetch = async (path, init) => {
    calls.push({ path: String(path), init });
    return Response.json({ count: 1, ids: ['new'], token: 'token', titles: ['測試'] });
  };
  await assert.rejects(importScriptFile(new File(['data'], 'wrong.txt')), /JSON/);
  await assert.rejects(importScriptFile(new File([], 'empty.json')), /JSON/);
  assert.equal(calls.length, 0);
  const file = new File(['{"format":"takoyaki-scripts"}'], 'scripts.json', { type: 'application/json' });
  assert.equal((await importScriptFile(file)).count, 1);
  assert.equal(calls[0].path, '/api/v1/scripts/transfer/import');
  assert.equal(calls[0].init?.body, file);
  assert.deepEqual(calls[0].init?.headers, { 'Content-Type': 'application/octet-stream' });
  await createScriptShare(['a', 'b']);
  assert.equal(calls[1].init?.body, JSON.stringify({ ids: ['a', 'b'] }));
  const controller = new AbortController();
  await readScriptShare('token', controller.signal);
  assert.equal(calls[2].init?.signal, controller.signal);
  await importScriptShare('token'); assert.match(calls[3].path, /shares\/token\/import$/);
  await revokeScriptShare('token'); assert.equal(calls[4].init?.method, 'DELETE');
});

test('後端拒絕匯入或撤銷時顯示實際錯誤，不假裝成功', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async () => Response.json({ error: { message: '分享已撤銷' } }, { status: 404 });
  await assert.rejects(importScriptShare('token'), /分享已撤銷/);
  await assert.rejects(revokeScriptShare('token'), /分享已撤銷/);
});


test('分享連結只接受本站完整網址及本機同埠別名', async () => {
  const { parseScriptShareLink } = await import('../src/data/scriptTransfer');
  const token = 'a'.repeat(64);
  const origin = 'http://127.0.0.1:5190';
  assert.equal(parseScriptShareLink('  '+origin+'/scripts/shared/'+token+'  ', origin), token);
  assert.equal(parseScriptShareLink('http://localhost:5190/scripts/shared/'+token+'/', origin), token);
  for (const link of ['invalid', '/scripts/shared/'+token, 'https://evil.test/scripts/shared/'+token,
    'http://localhost:5191/scripts/shared/'+token, origin+'/scripts/shared/short',
    origin+'/scripts/shared/'+token+'?next=evil', origin+'/scripts/shared/'+token+'#x',
    'http://user@127.0.0.1:5190/scripts/shared/'+token]) {
    assert.throws(() => parseScriptShareLink(link, origin), /完整劇本連結/);
  }
});


test('登入接續導入共用請求，避免元件重掛載重複新增', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json({ count: 1, ids: ['new'] }); };
  const { importScriptShareAfterLogin } = await import('../src/data/scriptTransfer');
  const [a, b] = await Promise.all([importScriptShareAfterLogin('resume-test'), importScriptShareAfterLogin('resume-test')]);
  assert.equal(calls, 1); assert.deepEqual(a, b);
});

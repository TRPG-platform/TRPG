import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { clearReturnPath, readReturnPath, rememberReturnPath, returnPathFrom } from '../src/auth/returnPath';

beforeEach(() => {
  const items = new Map<string, string>();
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => { items.set(key, value); },
    removeItem: (key: string) => { items.delete(key); },
  } });
});

test('登入頁網址的 ?redirect= 只接受站內路徑，沒有或不合法時回首頁', () => {
  assert.equal(returnPathFrom('?redirect=%2Fjoin%2FA7F3K9'), '/join/A7F3K9');
  assert.equal(returnPathFrom(''), '/');
  assert.equal(returnPathFrom('?redirect=https%3A%2F%2Fexample.com'), '/');
  assert.equal(returnPathFrom('?redirect=%2F%2Fexample.com'), '/');
});

test('Google、Discord 登入前記住要去的頁面，讀過並清掉後就沒有了', () => {
  rememberReturnPath('/join/A7F3K9');
  assert.equal(readReturnPath(), '/join/A7F3K9');
  clearReturnPath();
  assert.equal(readReturnPath(), null);
});

test('沒有要去的頁面時，會清掉上一次留下的', () => {
  rememberReturnPath('/join/A7F3K9');
  rememberReturnPath('/');
  assert.equal(readReturnPath(), null);
});

test('存的內容不是站內路徑時不採用', () => {
  sessionStorage.setItem('takoyaki.returnPath', '//example.com');
  assert.equal(readReturnPath(), null);
});

test('Google、Discord 登入失敗回到登入頁時，仍然記得要去的頁面；一般登入頁不受影響', () => {
  rememberReturnPath('/join/A7F3K9');
  assert.equal(returnPathFrom('?google=cancelled'), '/join/A7F3K9');
  assert.equal(returnPathFrom('?discord=failed'), '/join/A7F3K9');
  assert.equal(returnPathFrom(''), '/');
});

test('sessionStorage 不能用時不會出錯', () => {
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get() { throw new Error('blocked'); } });
  rememberReturnPath('/join/A7F3K9');
  assert.equal(readReturnPath(), null);
  clearReturnPath();
});

import { test } from 'node:test';
import assert from 'node:assert/strict';

// 測試網站的「閒置彩蛋」開關（只在測試網站分支）

const stored = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) },
});

/** 重新載入模組，等於重新整理頁面 */
let reloads = 0;
const reload = () =>
  import(`../src/data/easterEggPreference.ts?reload=${(reloads += 1)}`) as Promise<typeof import('../src/data/easterEggPreference.ts')>;

test('沒設定過時彩蛋是開的', async () => {
  stored.clear();
  assert.equal((await reload()).getEasterEggSetting(), true);
});

test('關掉後重新整理還是關的，打開後也會記住', async () => {
  const page = await reload();
  page.setEasterEggSetting(false);
  assert.equal(page.getEasterEggSetting(), false);
  assert.equal((await reload()).getEasterEggSetting(), false);
  page.setEasterEggSetting(true);
  assert.equal((await reload()).getEasterEggSetting(), true);
});

test('別的分頁關掉或打開，這個分頁馬上跟著變', async () => {
  const pageWindow = new EventTarget();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: pageWindow });
  try {
    stored.clear();
    const page = await reload();
    /** 瀏覽器在別的分頁改了 localStorage 後，會通知這個分頁 */
    const changeElsewhere = (key: string, value: string) => {
      stored.set(key, value);
      pageWindow.dispatchEvent(Object.assign(new Event('storage'), { key }));
    };
    changeElsewhere('takoyaki.easterEgg', 'off');
    assert.equal(page.getEasterEggSetting(), false);
    changeElsewhere('takoyaki.other', 'on');
    assert.equal(page.getEasterEggSetting(), false);
    changeElsewhere('takoyaki.easterEgg', 'on');
    assert.equal(page.getEasterEggSetting(), true);
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
  }
});

test('瀏覽器不給存時，這次分頁內還是關得掉', async () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('不能存取');
    },
  });
  const page = await reload();
  assert.equal(page.getEasterEggSetting(), true);
  page.setEasterEggSetting(false);
  assert.equal(page.getEasterEggSetting(), false);
});

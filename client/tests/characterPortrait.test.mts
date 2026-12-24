import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createCharacterInApi,
  PortraitUploadError,
  saveCharacterToApi as saveCharacter,
  type CharacterChanges,
} from '../src/data/characterApi';

const DATA_URL = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 1, 2]).toString('base64')}`;
const changes = (portraitUrl: string | null): CharacterChanges => ({
  name: '測試',
  occupation: '',
  tags: [],
  ruleData: {},
  portraitUrl,
  updatedAt: 'v1',
});

type Call = { url: string; method: string | undefined; body: unknown };

/** 換掉 fetch，記下送出的請求；data: 網址照常讀取。 */
async function withFetch(reply: (call: Call) => Response, run: (calls: Call[]) => Promise<void>) {
  const original = globalThis.fetch;
  const calls: Call[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith('data:')) return original(url);
    const call = { url, method: init?.method, body: init?.body };
    calls.push(call);
    return reply(call);
  };
  try {
    await run(calls);
  } finally {
    globalThis.fetch = original;
  }
}

const isPortrait = (call: Call) => call.url.endsWith('/portrait');

test('選了新肖像：先存欄位（不送圖片內容），再用 multipart 上傳肖像', async () => {
  await withFetch(
    (call) =>
      Response.json(
        isPortrait(call)
          ? { id: 'c1', portraitUrl: '/api/uploads/portraits/new.jpg', updatedAt: 'v3' }
          : { id: 'c1', portraitUrl: null, updatedAt: 'v2' },
      ),
    async (calls) => {
      const saved = await saveCharacter('c1', changes(DATA_URL));
      assert.deepEqual(
        calls.map(({ url, method }) => [method, url]),
        [
          ['PUT', '/api/v1/characters/c1'],
          ['PUT', '/api/v1/characters/c1/portrait'],
        ],
      );
      const fields = JSON.parse(String(calls[0].body));
      assert.equal('portraitUrl' in fields, false);
      assert.equal(fields.updatedAt, 'v1');
      const file = (calls[1].body as FormData).get('portrait') as File;
      assert.equal(file.type, 'image/jpeg');
      assert.equal(file.size, 5);
      assert.equal(saved.portraitUrl, '/api/uploads/portraits/new.jpg');
      assert.equal(saved.updatedAt, 'v3');
    },
  );
});

test('沒換肖像：只存欄位，portraitUrl 照舊送出', async () => {
  for (const portraitUrl of [null, '/api/uploads/portraits/old.jpg']) {
    await withFetch(
      () => Response.json({ id: 'c1', portraitUrl, updatedAt: 'v2' }),
      async (calls) => {
        await saveCharacter('c1', changes(portraitUrl));
        assert.equal(calls.length, 1);
        assert.equal(JSON.parse(String(calls[0].body)).portraitUrl, portraitUrl);
      },
    );
  }
});

test('欄位存檔被拒（版本衝突）：不上傳肖像，丟出伺服器的訊息', async () => {
  await withFetch(
    () =>
      Response.json(
        { error: { code: 'conflict', message: '角色卡已在別處更新' } },
        { status: 409 },
      ),
    async (calls) => {
      await assert.rejects(saveCharacter('c1', changes(DATA_URL)), /角色卡已在別處更新/);
      assert.equal(calls.length, 1);
    },
  );
});

test('肖像上傳失敗：錯誤附上已存好的角色，再按一次才不會版本衝突', async () => {
  await withFetch(
    (call) =>
      isPortrait(call)
        ? Response.json({ error: { message: '肖像檔案不能超過 3 MB' } }, { status: 400 })
        : Response.json({ id: 'c1', portraitUrl: null, updatedAt: 'v2' }),
    async () => {
      await assert.rejects(saveCharacter('c1', changes(DATA_URL)), (error) => {
        assert.ok(error instanceof PortraitUploadError);
        assert.match(error.message, /肖像檔案不能超過 3 MB/);
        assert.equal(error.saved.updatedAt, 'v2');
        return true;
      });
    },
  );
});

test('確定新增：一次 POST 整張卡，有新肖像時用新角色的 id 上傳', async () => {
  await withFetch(
    (call) =>
      Response.json({ id: 'c9', portraitUrl: null, updatedAt: isPortrait(call) ? 'v2' : 'v1' }),
    async (calls) => {
      const saved = await createCharacterInApi(changes(DATA_URL));
      assert.deepEqual(
        calls.map(({ url, method }) => [method, url]),
        [
          ['POST', '/api/v1/characters'],
          ['PUT', '/api/v1/characters/c9/portrait'],
        ],
      );
      const fields = JSON.parse(String(calls[0].body));
      assert.deepEqual(fields, { name: '測試', occupation: '', tags: [], ruleData: {} });
      assert.equal(saved.updatedAt, 'v2');
    },
  );
});

test('確定新增被拒：只送一次，丟出伺服器的訊息', async () => {
  await withFetch(
    () => Response.json({ error: { message: '職業點數超出上限' } }, { status: 400 }),
    async (calls) => {
      await assert.rejects(createCharacterInApi(changes(DATA_URL)), /職業點數超出上限/);
      assert.equal(calls.length, 1);
    },
  );
});

test('確定新增後肖像上傳失敗：錯誤附上已建立的角色，再按一次才不會重複新增', async () => {
  await withFetch(
    (call) =>
      isPortrait(call)
        ? Response.json({ error: { message: '肖像檔案不能超過 3 MB' } }, { status: 400 })
        : Response.json({ id: 'c9', portraitUrl: null, updatedAt: 'v1' }),
    async () => {
      await assert.rejects(createCharacterInApi(changes(DATA_URL)), (error) => {
        assert.ok(error instanceof PortraitUploadError);
        assert.equal(error.saved.id, 'c9');
        return true;
      });
    },
  );
});

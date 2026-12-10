import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankRuleData } from '@takoyaki/shared';
import { applySanityLoss, resolveSanityLoss } from '../src/characters/sanity.ts';

// percentile-checks「Sanity check」範例表：目前 SAN、損失、扣完、INT 檢定提示、永久性瘋狂
const EXAMPLES = [
  [65, 1, 64, false, false],
  [65, 4, 61, false, false],
  [65, 7, 58, true, false],
  [3, 5, 0, true, true],
];

for (const [previousSan, loss, san, needsIntCheck, isPermanentlyInsane] of EXAMPLES) {
  test(`SAN ${previousSan} 損失 ${loss} 變成 ${san}`, () => {
    assert.deepEqual(resolveSanityLoss(previousSan, loss), {
      previousSan,
      san,
      needsIntCheck,
      isPermanentlyInsane,
    });
  });
}

test('INT 檢定提示從損失 5 點開始，看擲出的損失而不是實際扣掉的點數', () => {
  assert.equal(resolveSanityLoss(65, 4).needsIntCheck, false);
  assert.equal(resolveSanityLoss(65, 5).needsIntCheck, true);
  assert.equal(resolveSanityLoss(2, 5).needsIntCheck, true);
});

test('剛好扣到 0 是永久性瘋狂，剩 1 不是', () => {
  assert.equal(resolveSanityLoss(4, 4).isPermanentlyInsane, true);
  assert.equal(resolveSanityLoss(5, 4).isPermanentlyInsane, false);
});

test('損失 0 點時 SAN 不變', () => {
  assert.equal(resolveSanityLoss(65, 0).san, 65);
});

test('損失不是 0 以上的整數時丟錯', () => {
  for (const loss of [-1, 1.5, NaN, Infinity, '3', undefined]) {
    assert.throws(() => resolveSanityLoss(65, loss), RangeError);
  }
});

/** 假的 transaction：記下呼叫順序和寫入的內容。 */
function fakeTx(character) {
  const calls = [];
  const updates = [];
  return {
    calls,
    updates,
    $queryRaw: async () => {
      calls.push('lock');
      return [];
    },
    character: {
      findFirst: async ({ where }) => {
        calls.push('read');
        assert.equal(where.deletedAt, null);
        return character;
      },
      update: async (args) => {
        calls.push('write');
        updates.push(args);
      },
    },
  };
}

function ruleDataWithSan(san) {
  const ruleData = createBlankRuleData();
  ruleData.status.san = san;
  ruleData.status.hp = 7;
  ruleData.status.insanity = '暫時性瘋狂';
  return ruleData;
}

test('先鎖角色列再讀取，只改 SAN，其他欄位不動', async () => {
  const ruleData = ruleDataWithSan(65);
  const tx = fakeTx({ ruleData });
  const result = await applySanityLoss(tx, 'character', 4);
  assert.equal(result.san, 61);
  assert.deepEqual(tx.calls, ['lock', 'read', 'write']);
  assert.deepEqual(tx.updates, [
    {
      where: { id: 'character' },
      data: { ruleData: { ...ruleData, status: { ...ruleData.status, san: 61 } } },
    },
  ]);
});

test('SAN 歸 0 時瘋狂狀態改成永久性瘋狂', async () => {
  const tx = fakeTx({ ruleData: ruleDataWithSan(3) });
  await applySanityLoss(tx, 'character', 5);
  const { status } = tx.updates[0].data.ruleData;
  assert.equal(status.san, 0);
  assert.equal(status.insanity, '永久性瘋狂');
  assert.equal(status.hp, 7);
});

test('找不到角色時回 404，不寫入', async () => {
  const tx = fakeTx(null);
  await assert.rejects(applySanityLoss(tx, 'character', 1), { status: 404, code: 'not-found' });
  assert.deepEqual(tx.updates, []);
});

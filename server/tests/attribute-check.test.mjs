import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankRuleData } from '@takoyaki/shared';
import { getCharacterSkill } from '../src/game-interaction/other-groups.ts';
import { fixedRandom } from '../src/game-interaction/dice.ts';
import { judgeSanity, rollAdjustment } from '../src/game-interaction/percentile.ts';

test('屬性判定可以選 SAN，數值用角色目前的 SAN', async () => {
  const ruleData = createBlankRuleData();
  ruleData.status.san = 42;
  const db = {
    roomMember: { findUnique: async () => ({ characterId: 'character' }) },
    character: { findFirst: async () => ({ id: 'character', occupation: '', ruleData }) },
  };
  assert.deepEqual(await getCharacterSkill(db, 'room', 'user', 'SAN'), {
    characterId: 'character',
    name: '理智',
    value: 42,
  });
});

test('理智檢定：擲出 ≤ 目前 SAN 成功，100 一定失敗', () => {
  assert.deepEqual(judgeSanity(65, 40), { level: 'positive', label: '成功' });
  assert.deepEqual(judgeSanity(65, 65), { level: 'positive', label: '成功' });
  assert.deepEqual(judgeSanity(65, 66), { level: 'negative', label: '失敗' });
  assert.deepEqual(judgeSanity(100, 100), { level: 'negative', label: '失敗' });
  assert.deepEqual(judgeSanity(0, 1), { level: 'negative', label: '失敗' });
});

test('調整值：成功擲成功的算式、失敗擲失敗的算式', () => {
  const passed = rollAdjustment('1', '1d6', true, fixedRandom([]));
  assert.equal(passed?.expression, '1');
  assert.equal(passed?.total, 1);
  const failed = rollAdjustment('1', '1d6', false, fixedRandom([4]));
  assert.equal(failed?.expression, '1d6');
  assert.equal(failed?.total, 4);
  assert.equal(failed?.success, '1');
  assert.equal(failed?.failure, '1d6');
});

test('調整值都是 0 時不擲、不記錄', () => {
  assert.equal(rollAdjustment('0', '0', true, fixedRandom([])), null);
  assert.equal(rollAdjustment(' 0 ', '0', false, fixedRandom([])), null);
});

test('調整值的兩個算式都要合法，沒用到的那個也要檢查', () => {
  assert.throws(() => rollAdjustment('1', 'abc', true, fixedRandom([])), /算式格式錯誤/);
  assert.throws(() => rollAdjustment('', '1', true, fixedRandom([])), /算式格式錯誤/);
});

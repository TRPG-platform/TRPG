import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankRuleData } from '@takoyaki/shared';
import { applyRoomStats } from '../src/characters/roomStats.ts';

test('玩家只能修改目前狀態，GM 能修改屬性', () => {
  const ruleData = createBlankRuleData();
  const character = { name: '測試角色', occupation: '', tags: [], ruleData };
  assert.equal(applyRoomStats(character, { HP: 1 }, false).status.hp, 1);
  assert.throws(() => applyRoomStats(character, { STR: 60 }, false), /玩家只能/);
  const updated = applyRoomStats(character, { STR: 60 }, true);
  assert.equal(updated.attributes.STR.initial + updated.attributes.STR.adjustment, 60);
  assert.throws(() => applyRoomStats(character, { SAN: 500 }, true), /超出允許範圍/);
  assert.throws(() => applyRoomStats(character, { OTHER: 1 }, true), /不支援/);
});

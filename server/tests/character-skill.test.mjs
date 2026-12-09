import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankRuleData } from '@takoyaki/shared';
import { getCharacterSkill } from '../src/game-interaction/other-groups.ts';

test('技能檢定使用角色卡原始資料計算最終值', async () => {
  const ruleData = createBlankRuleData();
  ruleData.attributes.DEX = { initial: 50, adjustment: 5 };
  ruleData.status.luck = 38;
  ruleData.skills = [{ id: 'spot-hidden', occupation: 20, interest: 5, growth: 0, usedThisSession: false }];
  const db = {
    roomMember: { findUnique: async () => ({ characterId: 'character' }) },
    character: { findFirst: async () => ({ id: 'character', occupation: '', ruleData }) },
  };
  assert.deepEqual(await getCharacterSkill(db, 'room', 'user', 'DEX'), { characterId: 'character', name: '敏捷', value: 55 });
  assert.deepEqual(await getCharacterSkill(db, 'room', 'user', 'LUCK'), { characterId: 'character', name: '幸運', value: 38 });
  const skill = await getCharacterSkill(db, 'room', 'user', 'spot-hidden');
  assert.equal(skill.value, 50);
  assert.ok(skill.name);
  assert.equal((await getCharacterSkill(db, 'room', 'user', 'not-a-skill')).value, null);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_SKILLS, deriveSheet, findOccupation } from '@takoyaki/shared';
import {
  EXAMPLE_CHARACTERS,
  exampleChanges,
  exampleRuleData,
  topSkills,
} from '../src/features/characters/exampleCharacters';
import { parseCharacterInput } from '../../server/src/characters/characterInput';

test('五張範例角色，職業都不同，而且都在職業清單裡', () => {
  assert.equal(EXAMPLE_CHARACTERS.length, 5);
  assert.equal(new Set(EXAMPLE_CHARACTERS.map((item) => item.occupation)).size, 5);
  assert.equal(new Set(EXAMPLE_CHARACTERS.map((item) => item.id)).size, 5);
  for (const item of EXAMPLE_CHARACTERS) assert.ok(findOccupation(item.occupation), item.name);
});

test('職業點數和興趣點數剛好分配完，技能都存在', () => {
  const ids = new Set(ALL_SKILLS.map((skill) => skill.id));
  for (const item of EXAMPLE_CHARACTERS) {
    const sheet = deriveSheet(exampleRuleData(item), item.occupation);
    assert.equal(sheet.occupationPoints.used, sheet.occupationPoints.available, item.name);
    assert.equal(sheet.interestPoints.used, sheet.interestPoints.available, item.name);
    for (const [id] of item.skills) assert.ok(ids.has(id), `${item.name}：${id}`);
  }
});

test('八項屬性用同一組數字，偵察和聆聽都有 50 以上', () => {
  for (const item of EXAMPLE_CHARACTERS) {
    const values = item.attributes.slice(0, 8).sort((a, b) => a - b);
    assert.deepEqual(values, [40, 50, 50, 50, 60, 60, 70, 80], item.name);
    const { skills } = deriveSheet(exampleRuleData(item), item.occupation);
    assert.ok(skills['spot-hidden']!.final >= 50, item.name);
    assert.ok(skills.listen!.final >= 50, item.name);
  }
});

test('送到伺服器後內容完整保留，不會被拒絕或改掉', () => {
  for (const item of EXAMPLE_CHARACTERS) {
    const changes = exampleChanges(item);
    const saved = parseCharacterInput(changes);
    assert.equal(saved.name, item.name);
    assert.deepEqual({ version: 1, ...saved.ruleData }, exampleRuleData(item), item.name);
  }
});

test('每次領取都是新的一份，改了不影響範例', () => {
  const example = EXAMPLE_CHARACTERS[0]!;
  const first = exampleRuleData(example);
  first.weapons[0]!.name = '改過';
  first.skills[0]!.occupation = 0;
  assert.notEqual(exampleRuleData(example).weapons[0]!.name, '改過');
  assert.notEqual(exampleRuleData(example).skills[0]!.occupation, 0);
});

test('列出最高的技能', () => {
  const detective = EXAMPLE_CHARACTERS.find((item) => item.id === 'detective')!;
  assert.deepEqual(topSkills(detective, 2), ['偵察 70', '追蹤 60']);
});

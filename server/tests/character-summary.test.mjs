import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankRuleData } from '@takoyaki/shared';
import { toCharacterSummary } from '../src/characters/characterSummary.ts';

test('角色摘要只回傳允許的欄位且簡介最多 200 字', () => {
  const ruleData = createBlankRuleData();
  ruleData.identity.appearance = '測'.repeat(250);
  ruleData.backstory.beliefs = '私人背景';
  const summary = toCharacterSummary({ id: 'id', name: '角色', occupation: '', portraitUrl: null, ruleData });
  assert.equal([...summary.excerpt].length, 200);
  assert.equal('ruleData' in summary, false);
  assert.equal(JSON.stringify(summary).includes('私人背景'), false);
});

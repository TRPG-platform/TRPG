import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRemoteCommand, toRemoteDiceRoll, toRemoteSkillRoll, visibleRollsDuringAnimation } from '../src/features/dice/remoteDice';

test('多次擲骰顯示各次伺服器結果，不在前端重擲', () => {
  assert.deepEqual(parseRemoteCommand('2 3D6'), { rounds: 2, expression: '3D6' });
  const row = (id: string, values: number[]) => ({
    id, total: values.reduce((sum, value) => sum + value, 0),
    detail: { terms: [{ type: 'dice', sign: 1, sides: 6, values, kept: values }] },
  });
  const result = toRemoteDiceRoll([row('a', [1, 2, 3]), row('b', [4, 5, 6])] as never, '3D6', false);
  assert.equal(result.value, null);
  assert.deepEqual(result.rounds?.map((round) => round.value), [6, 15]);
  assert.deepEqual(result.rounds?.[0].dice.map((die) => die.value), [1, 2, 3]);
  assert.throws(() => parseRemoteCommand('51 3D6'), /1 到 50/);
});

test('本人動畫完成前不顯示新擲骰紀錄，仍可看到其他玩家紀錄', () => {
  const rows = [
    { id: 'new', rollerId: 'me' },
    { id: 'other', rollerId: 'player' },
    { id: 'old', rollerId: 'me' },
  ] as never;
  const before = visibleRollsDuringAnimation(rows, 'me', true, new Set(['old']));
  assert.deepEqual(before.map((item) => item.id), ['other', 'old']);
  const after = visibleRollsDuringAnimation(rows, 'me', false, new Set(['old']));
  assert.deepEqual(after.map((item) => item.id), ['new', 'other', 'old']);
});


test('困難檢定顯示調整後的門檻並保留伺服器的通過結果', () => {
  const result = toRemoteSkillRoll({
    id: 'skill', rollerId: 'pl', expression: '1d100', total: 31, diceValues: [31, 21],
    skillName: '偵查', target: 60, resultLabel: '成功', detail: null,
    isHidden: true, createdAt: '2026-12-09T00:00:00Z', difficulty: 'hard',
    bonusDice: -1, isPassed: false,
  });
  assert.deepEqual(result.result, { label: '成功', name: '偵查', target: 30, success: false });
  assert.deepEqual(result.dice, [{ faces: 100, value: 31 }]);
  assert.equal(result.hidden, true);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listRoomDice, rollRoomSkill } from '../src/data/roomDice';

test('最新一頁截斷批次時補齊該批結果', async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  const batch = { batchId: 'batch', batchCount: 2 };
  globalThis.fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    return Response.json(url.includes('before=')
      ? [{ id: 'older', detail: { ...batch, batchIndex: 0 } }, { id: 'unrelated', detail: null }]
      : [...Array.from({ length: 49 }, (_, index) => ({ id: `new-${index}`, detail: null })),
        { id: 'newer', detail: { ...batch, batchIndex: 1 } }]);
  };
  try {
    const result = await listRoomDice('ABC123');
    assert.equal(result.length, 51);
    assert.equal(result[result.length - 1].id, 'older');
    assert.equal(calls.length, 2);
    assert.match(calls[1], /before=newer/);
  } finally { globalThis.fetch = original; }
});


test('技能檢定只送技能、難度、獎懲骰和暗骰設定，採用伺服器結果', async () => {
  const original = globalThis.fetch;
  const requests: Array<{ url: string; method?: string; body: unknown }> = [];
  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), method: init?.method, body: JSON.parse(String(init?.body)) });
    return Response.json({ total: 31, target: 60, isPassed: false, resultLabel: '成功' });
  };
  try {
    const result = await rollRoomSkill('ABC123', 'spot-hidden', true, { difficulty: 'hard', bonusDice: -1 });
    assert.deepEqual(requests[0], {
      url: '/api/v1/rooms/ABC123/skill-checks',
      method: 'POST',
      body: { skillId: 'spot-hidden', difficulty: 'hard', bonusDice: -1, isHidden: true, successAdjust: '0', failureAdjust: '0' },
    });
    assert.equal(result.target, 60);
    assert.equal(result.isPassed, false);
    assert.equal(result.resultLabel, '成功');
    await rollRoomSkill('ABC123', 'INT', false);
    assert.deepEqual(requests[1].body, { skillId: 'INT', difficulty: 'normal', bonusDice: 0, isHidden: false, successAdjust: '0', failureAdjust: '0' });
  } finally {
    globalThis.fetch = original;
  }
});

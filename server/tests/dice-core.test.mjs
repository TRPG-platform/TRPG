import test from 'node:test';
import assert from 'node:assert/strict';
import { fixedRandom, rollExpression } from '../src/game-interaction/dice.ts';

test('擲骰算式保留指定骰值並加上修正值', () => {
  const result = rollExpression('3d6kh2+2', fixedRandom([1, 6, 4]));
  assert.deepEqual(result.diceValues, [1, 6, 4]);
  assert.deepEqual(result.keptValues, [6, 4]);
  assert.equal(result.total, 12);
});

test('不合法的骰數、面數及保留顆數會被拒絕', () => {
  assert.throws(() => rollExpression('201d6', fixedRandom([])));
  assert.throws(() => rollExpression('150d6+150d6', () => 1), /最多擲 200 顆/);
  assert.throws(() => rollExpression('1d1', fixedRandom([])));
  assert.throws(() => rollExpression('2d6kh3', fixedRandom([])));
  assert.throws(() => rollExpression(`1d6${'+1'.repeat(40)}`, fixedRandom([])), /最多 80 個字元/);
  assert.throws(() => rollExpression('not-dice', fixedRandom([])));
});

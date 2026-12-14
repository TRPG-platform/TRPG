import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveEffects } from '../src/features/game-room/effectsPreference';

test('玩家要房間特效和自己的開關都開才播', () => {
  assert.equal(resolveEffects(true, true, false), true);
  assert.equal(resolveEffects(true, false, false), false);
  assert.equal(resolveEffects(false, true, false), false);
});

test('GM 只看房間特效，不受個人開關影響', () => {
  assert.equal(resolveEffects(true, false, true), true);
  assert.equal(resolveEffects(false, true, true), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { canDeleteMessage, canSeeHiddenRoll, canSeeMessage, canWhisper } from '../src/game-interaction/permissions.ts';

test('私訊限制及對話內容不會對其他成員開放', () => {
  const rules = { gmId: 'gm', allowGmToPlayerWhispers: false, allowPlayerToPlayerWhispers: false };
  assert.equal(canWhisper(rules, 'gm', 'player'), false);
  assert.equal(canWhisper(rules, 'player', 'gm'), true);
  assert.equal(canWhisper(rules, 'player', 'other'), false);
  assert.equal(canWhisper(rules, 'player', 'player'), false);
  const message = { channel: 'whisper', senderId: 'player', recipientId: 'other' };
  assert.equal(canSeeMessage(rules, 'gm', message), false);
  assert.equal(canSeeMessage(rules, 'player', message), true);
  assert.equal(canSeeMessage(rules, 'other', message), true);
});

test('暗骰和訊息刪除權限依角色隔離', () => {
  const rules = { gmId: 'gm', allowGmToPlayerWhispers: true, allowPlayerToPlayerWhispers: true };
  assert.equal(canSeeHiddenRoll(rules, 'gm', 'player'), true);
  assert.equal(canSeeHiddenRoll(rules, 'player', 'player'), true);
  assert.equal(canSeeHiddenRoll(rules, 'other', 'player'), false);
  assert.equal(canDeleteMessage(rules, 'gm', { channel: 'main', senderId: 'player' }), true);
  assert.equal(canDeleteMessage(rules, 'gm', { channel: 'ooc', senderId: 'player' }), false);
  assert.equal(canDeleteMessage(rules, 'other', { channel: 'main', senderId: 'player' }), false);
});

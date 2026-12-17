import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultMaxPlayers, maxPlayersHint } from '../src/features/room-lobby/maxPlayers';

test('人數上限先帶入劇本的最多人數，限制在 1–10，沒填時是 4', () => {
  assert.equal(defaultMaxPlayers(6), 6);
  assert.equal(defaultMaxPlayers(10), 10);
  assert.equal(defaultMaxPlayers(12), 10);
  assert.equal(defaultMaxPlayers(0), 1);
  assert.equal(defaultMaxPlayers(null), 4);
});

test('改成和劇本不同的人數時，提示劇本建議的人數', () => {
  assert.equal(maxPlayersHint(6, { playerMin: 3, playerMax: 6 }), '已帶入劇本的人數上限，不含 GM');
  assert.equal(maxPlayersHint(10, { playerMin: 3, playerMax: 6 }), '劇本建議 3–6 人，不含 GM');
  assert.equal(maxPlayersHint(10, { playerMin: 4, playerMax: 4 }), '劇本建議 4 人，不含 GM');
  assert.equal(maxPlayersHint(4, { playerMin: null, playerMax: null }), '劇本沒有填適用人數，不含 GM');
});

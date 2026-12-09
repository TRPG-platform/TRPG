import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeRoomStatEdits } from '../client/src/data/roomStatEdits.ts';

const fields = [
  { label: 'HP', value: 10, min: 0, max: 12 },
  { label: 'STR', value: 50, min: 1, max: 99 },
];
const player = { role: 'pl', characterId: 'one', readOnly: false };
const gm = { role: 'gm', characterId: 'gm', readOnly: false };

test('玩家只能編輯自己的目前狀態', () => {
  assert.deepEqual(mergeRoomStatEdits(player, 'one', fields, {}, { HP: 9 }), { HP: 9 });
  assert.throws(() => mergeRoomStatEdits(player, 'one', fields, {}, { STR: 60 }));
  assert.throws(() => mergeRoomStatEdits(player, 'two', fields, {}, { HP: 9 }));
});

test('GM 可以編輯其他角色的狀態及屬性', () => {
  assert.deepEqual(mergeRoomStatEdits(gm, 'one', fields, {}, { HP: 9, STR: 60 }), {
    HP: 9,
    STR: 60,
  });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { canEditRoomStats, mergeRoomStatEdits } from '../src/data/roomStatEdits.ts';

const actor = { role: 'pl', characterId: 'mine', readOnly: false } as const;
const fields = [
  { label: 'HP', value: 9, min: 0, max: 12 },
  { label: 'STR', value: 60, min: 1, max: 99 },
];

test('only the owner and GM can save; lobby preview is always read-only', () => {
  assert.ok(canEditRoomStats(actor, 'mine'));
  assert.ok(canEditRoomStats({ ...actor, role: 'gm' }, 'other'));
  assert.throws(() => mergeRoomStatEdits(actor, 'other', fields, {}, { HP: 7 }));
  assert.throws(() =>
    mergeRoomStatEdits({ ...actor, readOnly: true, role: 'gm' }, 'mine', fields, {}, { HP: 7 }),
  );
});

test('save merges only changed fields and respects numeric limits', () => {
  assert.deepEqual(mergeRoomStatEdits(actor, 'mine', fields, { STR: 70 }, { HP: 14 }), {
    STR: 70,
    HP: 12,
  });
  assert.throws(() => mergeRoomStatEdits(actor, 'mine', fields, {}, { STR: 2.5 }));
  assert.throws(() => mergeRoomStatEdits(actor, 'mine', fields, {}, { unknown: 1 }));
});

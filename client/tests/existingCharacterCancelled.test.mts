import assert from 'node:assert/strict';
import test from 'node:test';
import { wasExistingCharacterCancelled } from '../src/features/room-lobby/lobbyStats';

const state = (characterId: string | null, disallowExistingCharacters: boolean) => ({
  room: { settings: { disallowExistingCharacters } },
  members: [
    { userId: 'other', characterId: null },
    { userId: 'me', characterId },
  ],
  currentUserId: 'me',
});

test('GM 打開禁止既有角色、我選的角色被清掉時要提醒', () => {
  assert.equal(wasExistingCharacterCancelled('old', state(null, true)), true);
});

test('提醒過之後、還沒選過角色、角色還在、開關沒開時都不提醒', () => {
  assert.equal(wasExistingCharacterCancelled(null, state(null, true)), false);
  assert.equal(wasExistingCharacterCancelled('new', state('new', true)), false);
  assert.equal(wasExistingCharacterCancelled('old', state('new', true)), false);
  assert.equal(wasExistingCharacterCancelled('old', state(null, false)), false);
});

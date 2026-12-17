import { test } from 'node:test';
import assert from 'node:assert/strict';
import { senderDisplayName, type RoomStateSnapshot } from '../src/data/roomState';

// room-lobby「Leave the game room」：中途退出的玩家，訊息和擲骰仍顯示原本的暱稱。
const state = {
  members: [{ userId: 'gm', displayName: '星野' }],
  departedMembers: [{ userId: 'left', displayName: '波太透' }],
} as unknown as RoomStateSnapshot;

test('發送者名稱：成員、中途退出的玩家顯示暱稱，刪除帳號的人顯示已刪除的使用者', () => {
  assert.equal(senderDisplayName(state, 'gm'), '星野');
  assert.equal(senderDisplayName(state, 'left'), '波太透');
  assert.equal(senderDisplayName(state, 'deleted'), '已刪除的使用者');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteRoomCode } from '../src/features/auth/inviteCode';

test('登入後要去的頁面是邀請連結時，回傳大寫的房號', () => {
  assert.equal(inviteRoomCode('/join/A7F3K9'), 'A7F3K9');
  assert.equal(inviteRoomCode('/join/a7f3k9'), 'A7F3K9');
  assert.equal(inviteRoomCode('/join/A7F3K9/'), 'A7F3K9');
  assert.equal(inviteRoomCode('/join/A7F3K9?from=discord'), 'A7F3K9');
});

test('不是邀請連結，或房號格式不對時，不顯示邀請說明', () => {
  for (const target of ['/', '/join', '/join/', '/join/ABC', '/join/A7F3K99', '/join/A7F3K9/x', '/rooms/A7F3K9']) {
    assert.equal(inviteRoomCode(target), null, target);
  }
});

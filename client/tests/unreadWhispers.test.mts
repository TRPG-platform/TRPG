import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addUnread, clearUnread, removeUnread } from '../src/features/game-room/unreadWhispers';

const ME = 'me';
const whisper = (id: string, senderId: string) => ({ id, channel: 'whisper', senderId });

test('沒有正在看對方的分頁時，收到私訊算未讀', () => {
  assert.deepEqual(addUnread([], whisper('1', 'ling'), ME, ''), [{ id: '1', peerId: 'ling' }]);
  assert.deepEqual(addUnread([], whisper('1', 'ling'), ME, 'wei'), [{ id: '1', peerId: 'ling' }]);
});

test('正在看對方的分頁、自己傳的私訊、其他頻道的訊息都不算未讀', () => {
  assert.deepEqual(addUnread([], whisper('1', 'ling'), ME, 'ling'), []);
  assert.deepEqual(addUnread([], whisper('2', ME), ME, ''), []);
  assert.deepEqual(addUnread([], { id: '3', channel: 'main', senderId: 'ling' }, ME, ''), []);
});

test('同一則重複收到只算一次', () => {
  const unread = addUnread([], whisper('1', 'ling'), ME, '');
  assert.equal(addUnread(unread, whisper('1', 'ling'), ME, ''), unread);
});

test('點開一個人的分頁，只清掉他的未讀', () => {
  const unread = [
    { id: '1', peerId: 'ling' },
    { id: '2', peerId: 'wei' },
    { id: '3', peerId: 'ling' },
  ];
  assert.deepEqual(clearUnread(unread, 'ling'), [{ id: '2', peerId: 'wei' }]);
  assert.equal(clearUnread(unread, 'nobody'), unread);
});

test('未讀的私訊被刪除：還有別則就繼續算未讀，全刪完才沒有', () => {
  const unread = [
    { id: '1', peerId: 'ling' },
    { id: '2', peerId: 'ling' },
  ];
  assert.deepEqual(removeUnread(unread, '1'), [{ id: '2', peerId: 'ling' }]);
  assert.deepEqual(removeUnread(removeUnread(unread, '1'), '2'), []);
  assert.equal(removeUnread(unread, '9'), unread);
});

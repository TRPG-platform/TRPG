import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addUnread, clearUnread, removeUnread } from '../src/features/game-room/unreadWhispers';

const ME = 'me';
const whisper = (id: string, senderId: string) => ({ id, channel: 'whisper', senderId });

test('沒有正在看對方的分頁時，收到私訊算未讀', () => {
  assert.deepEqual(addUnread([], whisper('1', 'ling'), ME, ''), [{ id: '1', tab: 'whisper:ling' }]);
  assert.deepEqual(addUnread([], whisper('1', 'ling'), ME, 'whisper:wei'), [
    { id: '1', tab: 'whisper:ling' },
  ]);
  assert.deepEqual(addUnread([], whisper('1', 'ling'), ME, 'main'), [
    { id: '1', tab: 'whisper:ling' },
  ]);
});

for (const channel of ['main', 'ooc', 'clue']) {
  test(`${channel}：沒有正在看這個分頁時算未讀，正在看或自己傳的不算`, () => {
    const message = { id: '1', channel, senderId: 'ling' };
    const other = channel === 'main' ? 'ooc' : 'main';
    assert.deepEqual(addUnread([], message, ME, other), [{ id: '1', tab: channel }]);
    // GM 正在看劇本分頁
    assert.deepEqual(addUnread([], message, ME, ''), [{ id: '1', tab: channel }]);
    assert.deepEqual(addUnread([], message, ME, channel), []);
    assert.deepEqual(addUnread([], { ...message, senderId: ME }, ME, other), []);
  });
}

test('正在看對方的分頁、自己傳的私訊不算未讀', () => {
  assert.deepEqual(addUnread([], whisper('1', 'ling'), ME, 'whisper:ling'), []);
  assert.deepEqual(addUnread([], whisper('2', ME), ME, ''), []);
});

test('同一則重複收到只算一次', () => {
  const unread = addUnread([], whisper('1', 'ling'), ME, '');
  assert.equal(addUnread(unread, whisper('1', 'ling'), ME, ''), unread);
});

test('點開一個分頁，只清掉那個分頁的未讀', () => {
  const unread = [
    { id: '1', tab: 'whisper:ling' },
    { id: '2', tab: 'whisper:wei' },
    { id: '3', tab: 'whisper:ling' },
    { id: '4', tab: 'clue' },
  ];
  assert.deepEqual(clearUnread(unread, 'whisper:ling'), [
    { id: '2', tab: 'whisper:wei' },
    { id: '4', tab: 'clue' },
  ]);
  assert.deepEqual(clearUnread(unread, 'clue'), unread.slice(0, 3));
  assert.equal(clearUnread(unread, 'main'), unread);
});

test('未讀的訊息被刪除：還有別則就繼續算未讀，全刪完才沒有', () => {
  const unread = [
    { id: '1', tab: 'clue' },
    { id: '2', tab: 'clue' },
  ];
  assert.deepEqual(removeUnread(unread, '1'), [{ id: '2', tab: 'clue' }]);
  assert.deepEqual(removeUnread(removeUnread(unread, '1'), '2'), []);
  assert.equal(removeUnread(unread, '9'), unread);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickMyPlaying, type MyPlayingRoom } from '../src/data/myPlayingRooms';

// home-page「Upcoming recruiting games」：首頁近期開團只列跑團中、我是 GM 或玩家的房間。
const card = (title: string, scheduledAt: string | null, createdAt: string, role: MyPlayingRoom['role']): MyPlayingRoom => ({
  roomId: `room-${title}`, roomCode: 'A7F3K9', title, coverUrl: null, ruleLabel: 'CoC 7e', playStyle: '調查劇本',
  playerMin: 3, playerMax: 5, scheduledAt, createdAt, joinedCount: 2, maxPlayers: 5, role,
});
const mansion = card('洋詭異人館', '2026-11-11T12:00:00.000Z', '2026-11-05T04:00:00.000Z', 'gm');
const lost = card('失落的文明', '2026-11-12T12:00:00.000Z', '2026-11-08T04:00:00.000Z', 'pl');
const fog = card('霧都。追跡。', '2026-11-10T12:00:00.000Z', '2026-11-03T04:00:00.000Z', 'pl');
const playing = [mansion, lost, fog].map((room) => ({ room, status: 'playing' as const }));

test('依遊玩時間排序：開團時間最近的在前（規格 Example: sort order）', () => {
  assert.deepEqual(pickMyPlaying(playing, 'scheduled').map((room) => room.title), ['霧都。追跡。', '洋詭異人館', '失落的文明']);
});

test('依房間建立時間排序：最新建立的在前（規格 Example: creation order）', () => {
  assert.deepEqual(pickMyPlaying(playing, 'created').map((room) => room.title), ['失落的文明', '洋詭異人館', '霧都。追跡。']);
});

test('等待中、已結束的房間不出現；沒設開團時間的排最後', () => {
  const noTime = card('沒有時間', null, '2026-11-09T04:00:00.000Z', 'gm');
  const rooms = [
    ...playing,
    { room: noTime, status: 'playing' as const },
    { room: card('等待中', '2026-11-01T12:00:00.000Z', '2026-11-01T04:00:00.000Z', 'gm'), status: 'waiting' as const },
    { room: card('已結束', '2026-11-01T12:00:00.000Z', '2026-11-01T04:00:00.000Z', 'pl'), status: 'ended' as const },
  ];
  assert.deepEqual(pickMyPlaying(rooms, 'scheduled').map((room) => room.title), ['霧都。追跡。', '洋詭異人館', '失落的文明', '沒有時間']);
});

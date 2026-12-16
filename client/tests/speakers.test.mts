import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addSpeaker, inDisplayOrder, restoreSpeakers, speakerOf, type Speaker } from '../src/features/game-room/speakers';

const GM = 'gm';
const player = (senderId: string, id = `${senderId}-1`) => ({ id, senderId, speakerNpcId: null, speakerName: null });
const npc = (speakerNpcId: string, id = `${speakerNpcId}-1`) => ({ id, senderId: GM, speakerNpcId, speakerName: speakerNpcId });

/** 依序發言後，畫面上由左到右是誰 */
function shown(...messages: ReturnType<typeof player | typeof npc>[]) {
  const speakers = messages.reduce<readonly Speaker[]>((current, message) => {
    const next = speakerOf(message, GM);
    return next ? addSpeaker(current, next) : current;
  }, []);
  return inDisplayOrder(speakers).map((speaker) => `${speaker.side}:${speaker.npcName ?? speaker.userId}`);
}

test('玩家在右邊，NPC 在左邊', () => {
  assert.deepEqual(shown(player('切裡')), ['right:切裡']);
  assert.deepEqual(shown(player('切裡'), npc('圖書館員')), ['left:圖書館員', 'right:切裡']);
});

test('第三位發言時換掉最舊的那位', () => {
  assert.deepEqual(shown(player('切裡'), npc('圖書館員'), player('斯卓貝瑞')), ['left:圖書館員', 'right:斯卓貝瑞']);
});

test('兩位都是玩家或都是 NPC 時並排在同一邊', () => {
  assert.deepEqual(shown(player('切裡'), player('斯卓貝瑞')), ['right:切裡', 'right:斯卓貝瑞']);
  assert.deepEqual(shown(npc('圖書館員'), npc('老人')), ['left:圖書館員', 'left:老人']);
});

test('同一人再發言只算一位，位置不變，但算成最新的', () => {
  assert.deepEqual(shown(player('切裡'), player('斯卓貝瑞'), player('切裡', '第二則')), ['right:切裡', 'right:斯卓貝瑞']);
  assert.deepEqual(
    shown(player('切裡'), player('斯卓貝瑞'), player('切裡', '第二則'), player('波太透')),
    ['right:切裡', 'right:波太透'],
  );
});

test('GM 用自己的身分發言不顯示立繪，也不換掉畫面上的人', () => {
  assert.equal(speakerOf(player(GM), GM), null);
  assert.deepEqual(shown(player('切裡'), player('斯卓貝瑞'), player(GM)), ['right:切裡', 'right:斯卓貝瑞']);
});

test('NPC 再發言時沿用原本的圖片網址，不重新下載', () => {
  const first = speakerOf(npc('圖書館員', '第一則'), GM)!;
  const again = speakerOf(npc('圖書館員', '第二則'), GM)!;
  assert.equal(addSpeaker([first], again)[0].messageId, '第一則');
});

test('進房間時補上先前的發言者，讀取期間的新發言算比較新', () => {
  const names = (speakers: readonly Speaker[]) => speakers.map((speaker) => speaker.npcName ?? speaker.userId);
  const earlier = [player('切裡'), npc('圖書館員')];
  assert.deepEqual(names(restoreSpeakers(earlier, [], GM)), ['切裡', '圖書館員']);
  assert.deepEqual(names(restoreSpeakers(earlier, [speakerOf(player('斯卓貝瑞'), GM)!], GM)), ['圖書館員', '斯卓貝瑞']);
  assert.deepEqual(names(restoreSpeakers(earlier, [speakerOf(player('切裡', '第二則'), GM)!], GM)), ['圖書館員', '切裡']);
});

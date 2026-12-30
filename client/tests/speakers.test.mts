import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addSpeaker, inDisplayOrder, npcImageMessages, speakerOf, syncSpeakers, type Speaker } from '../src/features/game-room/speakers';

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

test('玩家留最後兩位，並排在右邊；第三位玩家換掉最舊的那位', () => {
  assert.deepEqual(shown(player('切裡'), player('斯卓貝瑞')), ['right:切裡', 'right:斯卓貝瑞']);
  assert.deepEqual(shown(player('切裡'), player('斯卓貝瑞'), player('波太透')), ['right:斯卓貝瑞', 'right:波太透']);
});

test('NPC 只留最後一位', () => {
  assert.deepEqual(shown(npc('圖書館員'), npc('老人')), ['left:老人']);
});

test('NPC 和玩家分開計算，互相不會擠掉', () => {
  assert.deepEqual(
    shown(player('切裡'), player('斯卓貝瑞'), npc('圖書館員'), npc('老人')),
    ['left:老人', 'right:切裡', 'right:斯卓貝瑞'],
  );
  assert.deepEqual(
    shown(npc('圖書館員'), player('切裡'), player('斯卓貝瑞'), player('波太透')),
    ['left:圖書館員', 'right:斯卓貝瑞', 'right:波太透'],
  );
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

/** 由舊到新是誰 */
const names = (speakers: readonly Speaker[]) => speakers.map((speaker) => speaker.npcName ?? speaker.userId);
const speakersOf = (...messages: ReturnType<typeof player | typeof npc>[]) => syncSpeakers(messages, [], [], GM);

test('進房間時補上先前的發言者，讀取期間的新發言算比較新', () => {
  const earlier = [player('切裡'), npc('圖書館員')];
  assert.deepEqual(names(syncSpeakers(earlier, [], [], GM)), ['切裡', '圖書館員']);
  assert.deepEqual(names(syncSpeakers(earlier, [], speakersOf(player('斯卓貝瑞')), GM)), ['切裡', '圖書館員', '斯卓貝瑞']);
  assert.deepEqual(names(syncSpeakers(earlier, [], speakersOf(player('切裡', '第二則')), GM)), ['圖書館員', '切裡']);
});

test('重新連線後補上斷線期間的發言者，換掉比較舊的人', () => {
  const shownBefore = speakersOf(player('切裡'), npc('圖書館員'));
  const missed = [npc('老人'), player('斯卓貝瑞'), player('波太透')];
  assert.deepEqual(names(syncSpeakers(missed, shownBefore, [], GM)), ['老人', '斯卓貝瑞', '波太透']);
});

test('同一個場景重新讀取時，原本的人不會左右互換', () => {
  const shownBefore = speakersOf(player('切裡'), player('斯卓貝瑞'));
  const synced = syncSpeakers([player('斯卓貝瑞'), player('切裡', '第二則')], shownBefore, [], GM);
  assert.deepEqual(names(synced), ['斯卓貝瑞', '切裡']);
  assert.deepEqual(names(inDisplayOrder(synced)), ['切裡', '斯卓貝瑞']);
});

test('伺服器重開後名單是空的，畫面上的立繪照樣留著', () => {
  const shownBefore = speakersOf(player('切裡'), npc('圖書館員'));
  assert.deepEqual(names(syncSpeakers([], shownBefore, [], GM)), ['切裡', '圖書館員']);
});

test('聊天頭像：同一位 NPC 共用最舊那一則的圖片網址，玩家不列入', () => {
  const messages = [player('切裡'), npc('圖書館員', '第一則'), npc('老人', '第二則'), npc('圖書館員', '第三則')];
  assert.deepEqual([...npcImageMessages(messages)], [['圖書館員', '第一則'], ['老人', '第二則']]);
});

test('玩家去了別的場景：拿掉他的立繪，NPC 和其他玩家留在原位', () => {
  const shownBefore = speakersOf(player('切裡'), npc('圖書館員'), player('斯卓貝瑞'));
  const synced = syncSpeakers([npc('圖書館員'), player('斯卓貝瑞')], shownBefore, [], GM, ['切裡']);
  assert.deepEqual(names(inDisplayOrder(synced)), ['圖書館員', '斯卓貝瑞']);
});

test('GM 去看別的場景時，GM 說過話的 NPC 不會被當成離開', () => {
  assert.deepEqual(names(syncSpeakers([], speakersOf(npc('圖書館員')), [], GM, [GM])), ['圖書館員']);
});

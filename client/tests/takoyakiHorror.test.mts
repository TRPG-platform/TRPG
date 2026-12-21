import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLICKER_MS, GROUND_Y, TIMELINE, horrorFrame } from '../src/features/takoyaki-horror/horrorTimeline.ts';

// 測試網站的附身章魚燒彩蛋（只在測試網站分支）

const T = TIMELINE;

test('先出現裂縫，章魚燒從裂縫跳出來落地後裂縫合上', () => {
  assert.equal(horrorFrame(0).tako, null);
  assert.ok(horrorFrame(200).rift);
  assert.deepEqual(horrorFrame(T.opened + 100).rift, { scaleX: 1, scaleY: 1 });
  const emerging = horrorFrame(T.emerge + 10).tako;
  assert.ok(emerging && emerging.scale < 0.5 && emerging.y < GROUND_Y);
  assert.equal(horrorFrame(T.landed).tako?.y, GROUND_Y);
  assert.equal(horrorFrame(T.closed + 1).rift, null);
});

test('盯著看的時候是正常的樣子、會眨眼，發瘋前瞳孔放大', () => {
  const staring = horrorFrame(4000).tako;
  assert.equal(staring?.possessed, 0);
  assert.equal(staring?.mouth, 0);
  assert.ok((horrorFrame(3390).tako?.blink ?? 0) > 0.9);
  assert.ok((horrorFrame(5800).tako?.pupil ?? 0) > (horrorFrame(4000).tako?.pupil ?? 0));
  assert.equal(horrorFrame(4000).shake, 0);
});

test('被附身時畫面震動、紅光閃爍，之後完全變身並張開嘴', () => {
  const flashes = [];
  for (let t = T.possess; t < T.possessed; t += 10) flashes.push(horrorFrame(t).isFlashing);
  assert.ok(flashes.includes(true) && flashes.includes(false));
  assert.ok(horrorFrame(T.possess + 10).shake > 0);
  const possessed = horrorFrame(T.possessed + 100).tako;
  assert.equal(possessed?.possessed, 1);
  assert.ok((possessed?.mouth ?? 0) > 0.4);
});

test('紅光一秒最多閃 3 次', () => {
  let flashes = 0;
  let wasFlashing = false;
  for (let t = T.possess; t < T.possess + 1000; t += 1) {
    const { isFlashing } = horrorFrame(t);
    if (isFlashing && !wasFlashing) flashes += 1;
    wasFlashing = isFlashing;
  }
  assert.ok(flashes <= 3, `一秒閃了 ${flashes} 次（間隔 ${FLICKER_MS}ms）`);
});

test('衝向螢幕時越來越大，撞上後黑屏，最後淡出結束', () => {
  const start = horrorFrame(T.lunge).tako?.scale ?? 0;
  const near = horrorFrame(T.hit - 1).tako?.scale ?? 0;
  assert.ok(near > start * 8);
  assert.equal(horrorFrame(T.hit).tako, null);
  assert.equal(horrorFrame(T.hit).black, 1);
  assert.equal(horrorFrame(T.hit).rift, null);
  assert.ok(horrorFrame(T.black + 200).black < 1);
  assert.equal(horrorFrame(T.end).isDone, true);
  assert.equal(horrorFrame(T.end - 1).isDone, false);
});

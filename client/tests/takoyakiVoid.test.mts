import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDLE_MS, LOAD_IDLE_MS, VIDEO_HEIGHT, VIDEO_WIDTH, nextAction, pickDomain, soundVolume, type VoidState } from '../src/features/takoyaki-void/voidRules.ts';
import { BLACK_MS, CUTS, CUT_MS, FALLEN_MS, PAINT_GAP_MS, PAINT_MS, createShards, pageDim, shardPose, splitPolygon } from '../src/features/takoyaki-void/shrineTimeline.ts';

// 測試網站的閒置彩蛋：無量空處、伏魔御廚子、美人魚演唱會、章魚燒海賊團（只在測試網站分支）

const state = (changes: Partial<VoidState>): VoidState => ({ idleMs: 0, isVisible: true, isPlaying: false, video: 'none', ...changes });

test('有在操作的人不會下載影片，閒置一陣子才開始下載', () => {
  assert.equal(nextAction(state({ idleMs: LOAD_IDLE_MS - 1 })), 'none');
  assert.equal(nextAction(state({ idleMs: LOAD_IDLE_MS })), 'load');
  assert.equal(nextAction(state({ idleMs: LOAD_IDLE_MS, video: 'loading' })), 'none');
});

test('閒置 10 秒而且影片下載好才播放', () => {
  assert.equal(IDLE_MS, 10_000);
  assert.equal(nextAction(state({ idleMs: IDLE_MS - 1, video: 'ready' })), 'none');
  assert.equal(nextAction(state({ idleMs: IDLE_MS, video: 'loading' })), 'none');
  assert.equal(nextAction(state({ idleMs: IDLE_MS, video: 'ready' })), 'play');
});

test('下載失敗、正在播放或分頁沒被看著時什麼都不做', () => {
  assert.equal(nextAction(state({ idleMs: IDLE_MS * 9, video: 'failed' })), 'none');
  assert.equal(nextAction(state({ idleMs: IDLE_MS, video: 'ready', isPlaying: true })), 'none');
  assert.equal(nextAction(state({ idleMs: IDLE_MS, video: 'ready', isVisible: false })), 'none');
  assert.equal(nextAction(state({ idleMs: IDLE_MS, isVisible: false })), 'none');
});

test('音量跟著背景音樂的設定，關掉或調到 0 就靜音', () => {
  assert.equal(soundVolume(false, 80), 0);
  assert.equal(soundVolume(true, 0), 0);
  assert.equal(soundVolume(true, 30), 0.6);
  assert.equal(soundVolume(true, 100), 1);
});

test('四支影片機會一樣', () => {
  assert.equal(pickDomain(0), 'void');
  assert.equal(pickDomain(0.249), 'void');
  assert.equal(pickDomain(0.25), 'shrine');
  assert.equal(pickDomain(0.499), 'shrine');
  assert.equal(pickDomain(0.5), 'mermaid');
  assert.equal(pickDomain(0.749), 'mermaid');
  assert.equal(pickDomain(0.75), 'crew');
  assert.equal(pickDomain(0.999), 'crew');
});

// 無量空處、美人魚和海賊團是「顏色、透明度」兩格，伏魔御廚子多一格後面的廟
for (const [name, panels] of [['takoyaki-void', 2], ['takoyaki-shrine', 3], ['takoyaki-mermaid', 2], ['takoyaki-crew', 2]] as const) {
  test(`${name}.mp4 是 ${panels} 格疊在一起的 H.264 影片`, () => {
    const file = readFileSync(new URL(`../src/features/takoyaki-void/${name}.mp4`, import.meta.url));
    assert.equal(file.toString('latin1', 4, 8), 'ftyp');
    const entry = file.indexOf('avc1', file.indexOf('stsd'));
    assert.equal(file.readUInt16BE(entry + 28), VIDEO_WIDTH);
    assert.equal(file.readUInt16BE(entry + 30), VIDEO_HEIGHT * panels);
  });
}

const area = (points: [number, number][]) =>
  Math.abs(points.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length]!;
    return sum + x * nextY - nextX * y;
  }, 0)) / 2;

test('一刀把方形切成兩塊，沒切到就維持一塊', () => {
  const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const halves = splitPolygon(square, { x: 5, y: 5, angle: 0 });
  assert.deepEqual(halves.map(area), [50, 50]);
  assert.equal(splitPolygon(square, { x: 5, y: 50, angle: 0 }).length, 1);
});

const SCREEN = { left: 0, top: 0, right: VIDEO_WIDTH, bottom: VIDEO_HEIGHT };

test('碎片拼起來剛好是整個畫面，沒有缺口也沒有重疊', () => {
  // 一般螢幕，以及比較寬、比較窄的視窗
  for (const screen of [SCREEN, { ...SCREEN, top: 40, bottom: 680 }, { ...SCREEN, left: 160, right: 1120 }]) {
    const shards = createShards(screen);
    assert.ok(shards.length > CUTS.length);
    const total = shards.reduce((sum, shard) => sum + area(shard.points), 0);
    assert.ok(Math.abs(total - (screen.right - screen.left) * (screen.bottom - screen.top)) < 0.01);
  }
});

test('剛切開時碎片在原位，最後全部掉光', () => {
  assert.ok(CUT_MS < FALLEN_MS && FALLEN_MS < BLACK_MS);
  // 碎片要在第一刀之前就分批畫完
  assert.ok(PAINT_MS + createShards(SCREEN).length * PAINT_GAP_MS < CUT_MS);
  for (const shard of createShards(SCREEN)) {
    const start = shardPose(shard, CUT_MS)!;
    assert.ok(Math.abs(start.x) < 1e-9 && Math.abs(start.y) < 1e-9 && start.rotate === 0);
    assert.equal(shardPose(shard, FALLEN_MS), null);
  }
});

test('頁面先慢慢變暗，全黑之後恢復原本的亮度', () => {
  assert.equal(pageDim(2_000), 0);
  assert.equal(pageDim(CUT_MS), 0.64);
  assert.equal(pageDim(BLACK_MS), 0);
});

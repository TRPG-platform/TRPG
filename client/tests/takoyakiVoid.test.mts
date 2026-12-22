import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDLE_MS, LOAD_IDLE_MS, VIDEO_HEIGHT, VIDEO_WIDTH, nextAction, soundVolume, type VoidState } from '../src/features/takoyaki-void/voidRules.ts';

// 測試網站的「無量空處」彩蛋（只在測試網站分支）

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

test('影片是上下兩半疊在一起的 mp4（上半顏色、下半透明度）', () => {
  const file = readFileSync(new URL('../src/features/takoyaki-void/takoyaki-void.mp4', import.meta.url));
  assert.equal(file.toString('latin1', 4, 8), 'ftyp');
  const entry = file.indexOf('avc1', file.indexOf('stsd'));
  assert.equal(file.readUInt16BE(entry + 28), VIDEO_WIDTH);
  assert.equal(file.readUInt16BE(entry + 30), VIDEO_HEIGHT * 2);
});

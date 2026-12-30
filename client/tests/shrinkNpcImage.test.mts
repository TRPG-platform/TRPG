import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shrunkSize } from '../src/features/scripts/shrinkNpcImage';

test('NPC 圖片等比例縮到最長邊 960，不變形', () => {
  assert.deepEqual(shrunkSize(1920, 1080), { width: 960, height: 540 });
  assert.deepEqual(shrunkSize(1122, 1402), { width: 768, height: 960 });
});

test('本來就比較小的圖片維持原尺寸', () => {
  assert.deepEqual(shrunkSize(600, 800), { width: 600, height: 800 });
});

test('很窄的圖片至少留 1 像素', () => {
  assert.deepEqual(shrunkSize(1, 5000), { width: 1, height: 960 });
});

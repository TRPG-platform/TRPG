import test from 'node:test';
import assert from 'node:assert/strict';
import { cropFrame, movePosition, npcObjectPosition } from '../src/data/npcImagePosition.ts';
import { npcImagePositions } from '../src/features/game-room/speakers.ts';

test('沒調整過的圖片從接近頂端的位置開始顯示', () => {
  assert.equal(npcObjectPosition(undefined), '50% 10%');
  assert.equal(npcObjectPosition(null), '50% 10%');
  assert.equal(npcObjectPosition({ x: 50, y: 34 }), '50% 34%');
});

test('直式圖上下移動、比 16:9 寬的圖左右移動、剛好 16:9 不用調整', () => {
  const portrait = cropFrame(480, 600);
  assert.equal(portrait.axis, 'y');
  assert.ok(Math.abs(portrait.size - 0.45) < 1e-9);
  assert.equal(cropFrame(600, 480).axis, 'y');
  const wide = cropFrame(3200, 900);
  assert.equal(wide.axis, 'x');
  assert.ok(Math.abs(wide.size - 0.5) < 1e-9);
  assert.equal(cropFrame(1920, 1080).axis, null);
  assert.equal(cropFrame(1366, 768).axis, null);
});

test('拖曳只改一個方向，取整數，不會超出圖片', () => {
  assert.deepEqual(movePosition({ x: 50, y: 10 }, 'y', 24.4), { x: 50, y: 34 });
  assert.deepEqual(movePosition({ x: 50, y: 10 }, 'x', -80), { x: 0, y: 10 });
  assert.deepEqual(movePosition({ x: 50, y: 10 }, 'y', 500), { x: 50, y: 100 });
});

test('同一位 NPC 的頭像位置以最新的發言為準', () => {
  const positions = npcImagePositions([
    { speakerNpcId: 'a', speakerImagePosition: { x: 50, y: 10 } },
    { speakerNpcId: 'b' },
    { speakerNpcId: null },
    { speakerNpcId: 'a', speakerImagePosition: { x: 50, y: 40 } },
  ]);
  assert.deepEqual(positions.get('a'), { x: 50, y: 40 });
  assert.equal(positions.get('b'), undefined);
});

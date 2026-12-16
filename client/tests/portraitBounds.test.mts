import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findOpaqueBounds } from '../src/features/characters/portraitBounds';

/** 用字元畫圖：# 不透明、. 透明、~ 幾乎透明的雜點。 */
function draw(rows: string[]) {
  const alpha = { '#': 255, '.': 0, '~': 5 } as Record<string, number>;
  const pixels = new Uint8ClampedArray(rows.join('').split('').flatMap((c) => [0, 0, 0, alpha[c]]));
  return findOpaqueBounds(pixels, rows[0].length, rows.length);
}

test('四周有透明空白：只留下人物的範圍', () => {
  assert.deepEqual(draw(['.....', '..#..', '.###.', '.....']), { x: 1, y: 1, width: 3, height: 2 });
});

test('沒有透明空白：範圍是整張圖', () => {
  assert.deepEqual(draw(['##', '##', '##']), { x: 0, y: 0, width: 2, height: 3 });
});

test('幾乎透明的雜點不算人物', () => {
  assert.deepEqual(draw(['~...', '..#.', '...~']), { x: 2, y: 1, width: 1, height: 1 });
});

test('整張都透明：回 null', () => {
  assert.equal(draw(['..', '..']), null);
});

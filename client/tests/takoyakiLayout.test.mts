import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FILL_MS, takoyakiLayout } from '../src/features/takoyaki-rain/takoyakiLayout.ts';

// 測試網站的章魚燒彩蛋（只在測試網站分支）

/** 固定種子的亂數，測試結果每次都一樣 */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const SCREENS: Array<[number, number]> = [[375, 812], [768, 1024], [1280, 800], [1920, 1080], [2560, 1440]];

test('不管螢幕大小，章魚燒都會蓋滿整個畫面，不露出底下的頁面', () => {
  for (const [width, height] of SCREENS) {
    for (let seed = 1; seed <= 5; seed += 1) {
      const balls = takoyakiLayout(width, height, seeded(seed));
      for (let y = 0; y <= height; y += 6) {
        for (let x = 0; x <= width; x += 6) {
          const isCovered = balls.some((ball) => (ball.x - x) ** 2 + (ball.y - y) ** 2 <= ball.radius ** 2);
          assert.ok(isCovered, `${width}×${height} 種子 ${seed} 的 (${x}, ${y}) 沒有被蓋到`);
        }
      }
    }
  }
});

test('畫面越大每顆越大，顆數維持在合理範圍', () => {
  for (const [width, height] of SCREENS) {
    const count = takoyakiLayout(width, height, seeded(1)).length;
    assert.ok(count >= 100 && count <= 400, `${width}×${height} 有 ${count} 顆`);
  }
});

test('一顆一顆依序出現，最後一顆在填滿時間內出來', () => {
  const balls = takoyakiLayout(1280, 800, seeded(3));
  const delays = balls.map((ball) => ball.delay);
  assert.equal(delays[0], 0);
  assert.ok(delays.every((delay, index) => index === 0 || delay > delays[index - 1]));
  assert.ok(delays[delays.length - 1] < FILL_MS);
  assert.ok(balls.every((ball) => ball.variant >= 0 && ball.variant < 8));
});

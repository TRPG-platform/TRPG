import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TERMITES,
  WEAPONS,
  createCracks,
  pathPoints,
  shotsDue,
  stepTermite,
  weaponByKey,
} from '../src/features/site-attack/attackRules.ts';

// 測試網站首頁的「攻擊網站」小遊戲（只在測試網站分支）

/** 固定種子的亂數，結果每次都一樣 */
function seeded(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
}

test('六種武器各有自己的數字鍵', () => {
  assert.equal(WEAPONS.length, 6);
  assert.equal(new Set(WEAPONS.map((weapon) => weapon.id)).size, 6);
  assert.equal(weaponByKey('1')?.id, 'hammer');
  assert.equal(weaponByKey('6')?.id, 'takoyaki');
  for (const key of ['0', '7', 'a', '', ' ', '1.0']) assert.equal(weaponByKey(key), undefined, key);
});

test('鐵鎚的裂痕從敲的位置往外長，不會超出範圍', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const { rays, rings } = createCracks(120, seeded(seed));
    assert.ok(rays.length >= 9 && rays.length <= 14);
    for (const ray of rays) {
      const distances = ray.map((point) => Math.hypot(point.x, point.y));
      assert.ok(distances[0] < 30);
      assert.ok(distances.every((distance, i) => i === 0 || distance > distances[i - 1]));
      assert.ok(distances.every((distance) => distance <= 120 * 1.3));
    }
    for (const ring of rings) assert.ok(ring.length === 2);
  }
});

test('滑鼠移得快時，中間會補點，痕跡不會斷掉', () => {
  const points = pathPoints({ x: 0, y: 0 }, { x: 100, y: 0 }, 10);
  assert.equal(points.length, 10);
  assert.deepEqual(points.at(-1), { x: 100, y: 0 });
  assert.deepEqual(pathPoints({ x: 5, y: 5 }, { x: 5, y: 5 }, 10), [{ x: 5, y: 5 }]);
});

test('機關槍依經過的時間決定射幾發，剩下的時間留到下次', () => {
  assert.deepEqual(shotsDue(50, 80), { count: 0, rest: 50 });
  assert.deepEqual(shotsDue(170, 80), { count: 2, rest: 10 });
});

test('白蟻不會走出畫面，數量有上限', () => {
  const random = seeded(7);
  let bug = { x: 2, y: 2, angle: Math.PI, speed: 40 };
  for (let i = 0; i < 5000; i++) {
    bug = stepTermite(bug, 0.05, { width: 300, height: 200 }, random);
    assert.ok(bug.x >= 0 && bug.x <= 300 && bug.y >= 0 && bug.y <= 200);
  }
  assert.ok(MAX_TERMITES <= 100);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MIN_HUE_GAP, dominantHue, hueDistance, pickSceneColors,
} from '../src/features/game-room/sceneColors';

/** 做出一張單色圖的像素（RGBA） */
function solid(r: number, g: number, b: number, count = 100) {
  return Array.from({ length: count }, () => [r, g, b, 255]).flat();
}

test('dominantHue：取出圖片的主要色相，灰色或黑色圖片回傳 null', () => {
  const darkBlue = dominantHue(solid(20, 40, 110));
  assert.ok(darkBlue !== null && hueDistance(darkBlue, 225) <= 10, `深藍色約 225 度，實際 ${darkBlue}`);
  const yellowBrown = dominantHue(solid(170, 120, 50));
  assert.ok(yellowBrown !== null && hueDistance(yellowBrown, 35) <= 10, `黃褐色約 35 度，實際 ${yellowBrown}`);
  assert.equal(dominantHue(solid(128, 128, 128)), null, '灰色');
  assert.equal(dominantHue(solid(5, 5, 8)), null, '幾乎全黑');
});

test('dominantHue：少量鮮豔像素也看得出顏色，大部分灰色時以有顏色的部分為準', () => {
  const pixels = [...solid(128, 128, 128, 80), ...solid(200, 40, 40, 20)];
  const hue = dominantHue(pixels);
  assert.ok(hue !== null && hueDistance(hue, 0) <= 10, `紅色約 0 度，實際 ${hue}`);
});

test('scene colors 範例表：照圖片取色，太像或太灰時改用不會撞色的顏色', () => {
  const library = dominantHue(solid(20, 40, 110)); // 夜晚的圖書館：深藍
  const castle = dominantHue(solid(170, 120, 50)); // 山丘上的古堡：黃褐
  const study = dominantHue(solid(200, 170, 120)); // 舊書房：米黃，跟古堡很像
  const photo = dominantHue(solid(90, 90, 90)); // 黑白照片
  const [a, b, c, d] = pickSceneColors([library, castle, study, photo]);

  assert.equal(a.source, 'image');
  assert.equal(a.hue, library);
  assert.equal(b.source, 'image');
  assert.equal(b.hue, castle);
  assert.equal(c.source, 'fallback-similar');
  assert.equal(d.source, 'fallback-gray');

  // 每兩個場景的色相都要分得開
  const hues = [a.hue, b.hue, c.hue, d.hue];
  for (let i = 0; i < hues.length; i += 1) {
    for (let j = i + 1; j < hues.length; j += 1) {
      assert.ok(hueDistance(hues[i], hues[j]) >= MIN_HUE_GAP, `場景 ${i + 1} 和 ${j + 1} 太像：${hues[i]}、${hues[j]}`);
    }
  }
  assert.match(a.color, /^hsl\(\d+ 70% 68%\)$/);
});

test('第一個場景就是灰色時，也會給一個顏色', () => {
  const [first] = pickSceneColors([null]);
  assert.equal(first.source, 'fallback-gray');
  assert.match(first.color, /^hsl\(/);
});

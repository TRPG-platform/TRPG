export type Bounds = { x: number; y: number; width: number; height: number };

/** 透明度低於這個值（0–255）就當成空白，避免去背後殘留的雜點影響範圍。 */
const MIN_ALPHA = 16;

/**
 * 找出圖片裡人物的範圍（不透明的部分）。
 * pixels 是 canvas getImageData 的 RGBA 資料；整張都透明時回 null。
 */
export function findOpaqueBounds(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): Bounds | null {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[(y * width + x) * 4 + 3] < MIN_ALPHA) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  if (right < 0) return null;
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

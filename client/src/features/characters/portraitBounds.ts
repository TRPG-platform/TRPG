export type Bounds = { x: number; y: number; width: number; height: number };

const MAX_PORTRAIT_SIDE = 480;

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

/** 把圖片的指定範圍畫到新的 canvas，最長邊超過 480px 就等比縮小。 */
export function drawScaled(image: HTMLImageElement, area: Bounds) {
  const scale = Math.min(1, MAX_PORTRAIT_SIDE / Math.max(area.width, area.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(area.width * scale));
  canvas.height = Math.max(1, Math.round(area.height * scale));
  const context = canvas.getContext('2d');
  context?.drawImage(
    image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height,
  );
  return { canvas, context, scale };
}

/** 切掉四周的透明空白。先在縮小的圖上找範圍，再換算回原圖，大圖才不會太慢。 */
export function trimTransparent(image: HTMLImageElement, whole: Bounds): Bounds {
  const { canvas, context, scale } = drawScaled(image, whole);
  if (!context) return whole;
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const found = findOpaqueBounds(data, canvas.width, canvas.height);
  if (!found) return whole;
  // 往外取整，人物邊緣才不會被切到
  const x = Math.floor(found.x / scale);
  const y = Math.floor(found.y / scale);
  const right = Math.min(whole.width, Math.ceil((found.x + found.width) / scale));
  const bottom = Math.min(whole.height, Math.ceil((found.y + found.height) / scale));
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * 讀取圖片並切掉四周的透明空白，回傳 data URL。
 * 圖片讀不到，或外部網站不允許讀取像素時會失敗，由呼叫端決定怎麼顯示。
 */
export async function loadTrimmedImage(url: string): Promise<string> {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();
  const whole = { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight };
  return drawScaled(image, trimTransparent(image, whole)).canvas.toDataURL('image/png');
}

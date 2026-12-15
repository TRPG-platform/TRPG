import { useEffect, useState } from 'react';

// 場景顏色：玩家列表和背景縮圖用顏色圓點對應場景（game-room-gm-tools「場景顏色從圖片取色」）。
// 取圖片的主要色相，固定亮度與鮮豔度；圖片太灰，或跟順序在前的場景太像時，改用離已用色相最遠的色相。

export type SceneColorSource = 'image' | 'fallback-gray' | 'fallback-similar';
export interface SceneColor { hue: number; color: string; source: SceneColorSource }

/** 色相差不到 40 度就算太像 */
export const MIN_HUE_GAP = 40;
const FIRST_FALLBACK_HUE = 45;

export const hueDistance = (a: number, b: number) => {
  const gap = Math.abs(a - b) % 360;
  return Math.min(gap, 360 - gap);
};

/** 只取色相，亮度和鮮豔度固定調高，深色背景上才看得清楚 */
export const sceneColorOf = (hue: number) => `hsl(${hue} 70% 68%)`;

/**
 * 從 RGBA 像素算出主要色相；幾乎沒有顏色（太灰或太黑）時回傳 null。
 * 每 10 度一格，越鮮豔、越亮的像素權重越高；相鄰三格加總，避免顏色剛好落在兩格交界。
 */
export function dominantHue(pixels: ArrayLike<number>): number | null {
  const bins = new Array<number>(36).fill(0);
  let colorful = 0;
  let count = 0;
  for (let i = 0; i + 2 < pixels.length; i += 4) {
    count += 1;
    const r = pixels[i] / 255;
    const g = pixels[i + 1] / 255;
    const b = pixels[i + 2] / 255;
    const max = Math.max(r, g, b);
    const delta = max - Math.min(r, g, b);
    if (delta < 0.04 || max < 0.08) continue;
    let hue = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
    hue = (hue * 60 + 360) % 360;
    const weight = (delta / max) * max;
    bins[Math.floor(hue / 10) % 36] += weight;
    colorful += weight;
  }
  // 有顏色的部分平均起來太少，就當作灰色圖片
  if (count === 0 || colorful / count < 0.01) return null;
  let best = 0;
  let bestScore = -1;
  for (let i = 0; i < 36; i += 1) {
    const score = bins[(i + 35) % 36] + bins[i] + bins[(i + 1) % 36];
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  return best * 10 + 5;
}

/** 離已用色相最遠的色相（每 5 度找一次） */
function farthestHue(used: readonly number[]) {
  if (used.length === 0) return FIRST_FALLBACK_HUE;
  let best = 0;
  let bestGap = -1;
  for (let hue = 0; hue < 360; hue += 5) {
    const gap = Math.min(...used.map((item) => hueDistance(item, hue)));
    if (gap > bestGap) {
      best = hue;
      bestGap = gap;
    }
  }
  return best;
}

/** 依場景順序決定顏色；imageHues 是每個場景圖片的主要色相（null = 太灰） */
export function pickSceneColors(imageHues: readonly (number | null)[]): SceneColor[] {
  const used: number[] = [];
  return imageHues.map((imageHue) => {
    const isSimilar = imageHue !== null && used.some((item) => hueDistance(item, imageHue) < MIN_HUE_GAP);
    const hue = imageHue === null || isSimilar ? farthestHue(used) : imageHue;
    used.push(hue);
    return {
      hue,
      color: sceneColorOf(hue),
      source: imageHue === null ? 'fallback-gray' : isSimilar ? 'fallback-similar' : 'image',
    };
  });
}

/** 讀圖片縮到 48×48 再取色；讀不到圖時當作灰色 */
function loadImageHue(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const size = 48;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return resolve(null);
      context.drawImage(image, 0, 0, size, size);
      try {
        resolve(dominantHue(context.getImageData(0, 0, size, size).data));
      } catch {
        resolve(null); // 跨網域圖片讀不到像素
      }
    };
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

const hueCache = new Map<string, Promise<number | null>>();

/**
 * 每個場景的顏色，key 是場景 id。scenes 的順序就是場景順序。
 * 目前在瀏覽器算；之後可以改成圖片上傳時算好存起來，所有人看到的顏色才一定一致。
 */
export function useSceneColors(scenes: readonly { id: string; imageUrl: string }[]) {
  const [colors, setColors] = useState<Record<string, SceneColor>>({});
  const key = scenes.map((scene) => `${scene.id}|${scene.imageUrl}`).join('\n');
  useEffect(() => {
    let isActive = true;
    const list = key ? key.split('\n').map((line) => {
      const [id, ...rest] = line.split('|');
      return { id, imageUrl: rest.join('|') };
    }) : [];
    void Promise.all(list.map((scene) => {
      if (!hueCache.has(scene.imageUrl)) hueCache.set(scene.imageUrl, loadImageHue(scene.imageUrl));
      return hueCache.get(scene.imageUrl)!;
    })).then((hues) => {
      if (!isActive) return;
      const picked = pickSceneColors(hues);
      setColors(Object.fromEntries(list.map((scene, index) => [scene.id, picked[index]])));
    });
    return () => {
      isActive = false;
    };
  }, [key]);
  return colors;
}

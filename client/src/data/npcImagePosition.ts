import type { ImagePosition } from '@takoyaki/shared';

/** GM 沒調整過時的位置：水平置中、靠近頂端，直式圖的臉才不會被裁掉 */
export const DEFAULT_IMAGE_POSITION: ImagePosition = { x: 50, y: 10 };

/** 素材庫的 NPC 格子是 16:9 */
const FRAME_RATIO = 16 / 9;

/** 轉成 CSS 的 object-position */
export function npcObjectPosition(position: ImagePosition | null | undefined): string {
  const { x, y } = position ?? DEFAULT_IMAGE_POSITION;
  return `${x}% ${y}%`;
}

export type CropAxis = 'x' | 'y';

/**
 * 16:9 的框放在整張圖上時，可以往哪個方向移動、佔那個方向多少（0–1）。
 * 圖片幾乎就是 16:9 時整張都看得到，不用調整（axis 是 null）。
 */
export function cropFrame(width: number, height: number): { axis: CropAxis | null; size: number } {
  const scale = width / height / FRAME_RATIO;
  const size = Math.min(scale, 1 / scale);
  if (size > 0.98) return { axis: null, size: 1 };
  return { axis: scale > 1 ? 'x' : 'y', size };
}

/** 把框往一個方向移動 delta 個百分點，不超出圖片 */
export function movePosition(position: ImagePosition, axis: CropAxis, delta: number): ImagePosition {
  return { ...position, [axis]: Math.round(Math.min(100, Math.max(0, position[axis] + delta))) };
}

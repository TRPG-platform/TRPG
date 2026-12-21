// 章魚燒彩蛋的排列（只在測試網站分支 codex/team-integration-1214，不進 dev）。
// 純計算、不碰畫面，方便測試「一定會蓋滿整個畫面」。

/** 閒置多久後出現 */
export const IDLE_MS = 10_000;
/** 從第一顆到最後一顆出現的總時間 */
export const FILL_MS = 2_400;
/** 每一顆彈出來的時間 */
export const POP_MS = 200;
/** 大約要幾顆蓋滿畫面；畫面越大，每顆越大，顆數不會暴增 */
const TARGET_COUNT = 220;
const MIN_CELL = 48;
const MAX_CELL = 140;

export interface TakoyakiBall {
  x: number;
  y: number;
  /** 半徑（已經乘上大小變化） */
  radius: number;
  rotation: number;
  /** 第幾毫秒開始彈出來 */
  delay: number;
  /** 用第幾種樣子（醬汁、美乃滋、柴魚的位置不同） */
  variant: number;
}

/**
 * 用錯開的格子排滿整個畫面，每格放一顆、位置稍微偏一點，再打亂出現的順序。
 * 半徑比格子的覆蓋範圍大，所以不管怎麼偏都不會露出底下的頁面。
 */
export function takoyakiLayout(width: number, height: number, random: () => number = Math.random, variants = 8): TakoyakiBall[] {
  const cell = Math.min(MAX_CELL, Math.max(MIN_CELL, Math.sqrt((width * height) / TARGET_COUNT)));
  const rowStep = cell * 0.86;
  const jitter = cell * 0.12;
  const spots: Array<[number, number]> = [];
  for (let row = 0, y = 0; y < height + rowStep; row += 1, y = row * rowStep) {
    const offset = row % 2 ? cell / 2 : 0;
    for (let x = offset - cell; x < width + cell; x += cell) {
      spots.push([x + (random() * 2 - 1) * jitter, y + (random() * 2 - 1) * jitter]);
    }
  }
  // 打亂順序：一顆一顆隨機冒出來，不是一排一排
  for (let i = spots.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const gap = FILL_MS / spots.length;
  return spots.map(([x, y], index) => ({
    x,
    y,
    radius: cell * 0.8 * (0.94 + random() * 0.14),
    rotation: (random() * 2 - 1) * 0.5,
    delay: index * gap,
    variant: index % variants,
  }));
}

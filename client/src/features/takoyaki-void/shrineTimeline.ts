// 「伏魔御廚子」彩蛋的時間軸（只在測試網站分支 codex/team-integration-1214，不進 dev）。
// 影片裡只有人物、斬擊、廟和火焰；把目前頁面變暗、切成碎片掉下去，由這裡算位置、pageShards.ts 畫。
// 時間單位毫秒、座標單位是影片的 1280×720，斜線的位置要和影片裡的斬擊一致。

type Point = [number, number];

/** 影片從時間軸的第幾毫秒開始 */
export const VIDEO_START_MS = 600;
/** 開始讓瀏覽器畫碎片：趕在第一刀之前一片一片畫完，才不會卡一下 */
export const PAINT_MS = 2_400;
/** 每畫一片休息多久，讓影片繼續順順地播 */
export const PAINT_GAP_MS = 80;
/** 第一刀落下，原本的頁面換成碎片 */
export const CUT_MS = 4_780;
/** 碎片全部掉完 */
export const FALLEN_MS = 6_700;
/** 全黑，廟可以收起來了；之後影片淡出，露出原本的頁面 */
export const BLACK_MS = 8_700;

export interface Cut {
  x: number;
  y: number;
  angle: number;
}

export const CUTS: readonly Cut[] = [
  { x: 640, y: 330, angle: 0.42 },
  { x: 420, y: 300, angle: -0.95 },
  { x: 900, y: 420, angle: -0.3 },
  { x: 600, y: 180, angle: 1.25 },
  { x: 1010, y: 250, angle: 0.95 },
  { x: 260, y: 520, angle: 0.18 },
  { x: 760, y: 560, angle: -0.62 },
];

/** 要切的範圍（影片座標） */
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Shard {
  points: Point[];
  center: Point;
  /** 開始掉落的時間 */
  fallAt: number;
  spin: number;
  drift: number;
}

export interface ShardPose {
  x: number;
  y: number;
  rotate: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function smooth(from: number, to: number, time: number): number {
  const k = clamp01((time - from) / (to - from));
  return k * k * (3 - 2 * k);
}

/** 用一條斜線把多邊形切成兩塊（沒切到就維持一塊） */
export function splitPolygon(points: Point[], { x, y, angle }: Cut): Point[][] {
  const side = ([px, py]: Point) => (py - y) * Math.cos(angle) - (px - x) * Math.sin(angle);
  const above: Point[] = [];
  const below: Point[] = [];
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length] ?? point;
    const from = side(point);
    const to = side(next);
    (from >= 0 ? above : below).push(point);
    if (from * to < 0) {
      const k = from / (from - to);
      const middle: Point = [point[0] + (next[0] - point[0]) * k, point[1] + (next[1] - point[1]) * k];
      above.push(middle);
      below.push(middle);
    }
  });
  return [above, below].filter((part) => part.length > 2);
}

/** 把範圍切成碎片；亂數用固定種子，同樣的視窗大小每次都切得一樣 */
export function createShards({ left, top, right, bottom }: Area): Shard[] {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let pieces: Point[][] = [[[left, top], [right, top], [right, bottom], [left, bottom]]];
  for (const cut of CUTS) pieces = pieces.flatMap((piece) => splitPolygon(piece, cut));
  return pieces.map((points) => {
    const center: Point = [
      points.reduce((sum, [x]) => sum + x, 0) / points.length,
      points.reduce((sum, [, y]) => sum + y, 0) / points.length,
    ];
    return {
      points,
      center,
      fallAt: 5_480 + random() * 330 + (720 - center[1]) * 0.35,
      spin: (random() - 0.5) * 1.1,
      drift: (center[0] - 640) * 0.22 + (random() - 0.5) * 60,
    };
  });
}

/** 碎片在這個時間的位移和旋轉；已經掉出畫面就回傳 null */
export function shardPose({ center, fallAt, spin, drift }: Shard, time: number): ShardPose | null {
  const falling = Math.max(0, (time - fallAt) / 1000);
  // 切開後先稍微分開，再一片片往下掉
  const gap = smooth(CUT_MS, 5_500, time) * 7;
  const y = ((center[1] - 360) / 360) * gap + 1_500 * falling * falling;
  if (time >= FALLEN_MS || y > 900) return null;
  return {
    x: ((center[0] - 640) / 500) * gap + drift * falling * 1.6,
    y,
    rotate: spin * falling * 1.4,
  };
}

/** 頁面變暗的程度（0 ～ 1），讓人物和紅字更明顯 */
export function pageDim(time: number): number {
  return time >= BLACK_MS ? 0 : 0.64 * smooth(2_200, 3_200, time);
}

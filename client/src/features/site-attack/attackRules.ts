// 「攻擊網站」小遊戲的規則（只在測試網站分支 codex/team-integration-1214，不進 dev）。
// 純計算，方便測試；random 都是 0 以上、未滿 1。

export type WeaponId = 'hammer' | 'gun' | 'flame' | 'saw' | 'termite' | 'takoyaki';

export interface Weapon {
  id: WeaponId;
  label: string;
  /** 怎麼用，顯示在按鈕提示 */
  hint: string;
}

/** 排列順序就是數字鍵 1 ～ 6 */
export const WEAPONS: readonly Weapon[] = [
  { id: 'hammer', label: '鐵鎚', hint: '點一下，敲出裂痕' },
  { id: 'gun', label: '機關槍', hint: '按住掃射' },
  { id: 'flame', label: '噴火器', hint: '按住燒黑畫面' },
  { id: 'saw', label: '電鋸', hint: '按住拖曳，鋸開畫面' },
  { id: 'termite', label: '白蟻', hint: '點一下，放一群白蟻出來啃' },
  { id: 'takoyaki', label: '章魚燒', hint: '點一下，丟一顆章魚燒' },
];

export function weaponByKey(key: string): Weapon | undefined {
  return /^[1-9]$/.test(key) ? WEAPONS[Number(key) - 1] : undefined;
}

export interface Point {
  x: number;
  y: number;
}

/** 同時在畫面上的白蟻上限，太多會變慢 */
export const MAX_TERMITES = 80;
/** 機關槍每發間隔（毫秒） */
export const GUN_INTERVAL_MS = 75;

export interface Cracks {
  /** 從中心往外的裂痕，座標以敲的位置為原點 */
  rays: Point[][];
  /** 連接相鄰兩條裂痕的短線 */
  rings: [Point, Point][];
}

/** 玻璃裂痕：往外放射的線，加上幾圈連接線。 */
export function createCracks(radius: number, random: () => number): Cracks {
  const count = 9 + Math.floor(random() * 6);
  const steps = [0.12, 0.3, 0.52, 0.76, 1];
  const rays = Array.from({ length: count }, (_, i) => {
    const angle = ((i + (random() - 0.5) * 0.7) / count) * Math.PI * 2;
    const reach = radius * (0.7 + random() * 0.6);
    let bend = 0;
    return steps.map((step) => {
      bend += (random() - 0.5) * 0.16;
      return { x: Math.cos(angle + bend) * reach * step, y: Math.sin(angle + bend) * reach * step };
    });
  });
  const rings: [Point, Point][] = [];
  for (const step of [1, 2, 3]) {
    rays.forEach((ray, i) => {
      if (random() < 0.3 + step * 0.12) return; // 越外圈越少
      rings.push([ray[step], rays[(i + 1) % count][step]]);
    });
  }
  return { rays, rings };
}

/** 從上一個位置到這個位置，每隔 gap 補一個點（不含起點、包含終點）。 */
export function pathPoints(from: Point, to: Point, gap: number): Point[] {
  const count = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / gap));
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 1) / count;
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  });
}

/** 累積的時間夠射幾發，剩下的時間留到下次。 */
export function shotsDue(elapsedMs: number, intervalMs: number): { count: number; rest: number } {
  const count = Math.floor(elapsedMs / intervalMs);
  return { count, rest: elapsedMs - count * intervalMs };
}

export interface Termite extends Point {
  angle: number;
  /** 每秒走幾個像素 */
  speed: number;
}

/** 白蟻隨意亂走，碰到畫面邊緣就轉回來。 */
export function stepTermite(
  bug: Termite,
  seconds: number,
  bounds: { width: number; height: number },
  random: () => number,
): Termite {
  let angle = bug.angle + (random() - 0.5) * 7 * seconds;
  let x = bug.x + Math.cos(angle) * bug.speed * seconds;
  let y = bug.y + Math.sin(angle) * bug.speed * seconds;
  if (x < 0 || x > bounds.width || y < 0 || y > bounds.height) {
    x = Math.min(bounds.width, Math.max(0, x));
    y = Math.min(bounds.height, Math.max(0, y));
    // 轉向畫面中間，再加一點隨機
    angle = Math.atan2(bounds.height / 2 - y, bounds.width / 2 - x) + (random() - 0.5);
  }
  return { ...bug, x, y, angle };
}

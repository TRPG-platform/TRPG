// 測試網站彩蛋「附身章魚燒」的時間軸（只在測試網站分支 codex/team-integration-1214，不進 dev）。
// 純計算：給動畫開始後經過的毫秒數，算出這一格要畫什麼，方便測試每一段的順序。
//
// 畫面座標固定是 640 × 360（元件會依螢幕高度等比放大、水平置中）：
// 裂縫中心在 (320, 150)，章魚燒落地在 (320, 262)。

/** 閒置多久後出現 */
export const IDLE_MS = 10_000;

/** 各段開始的時間（毫秒） */
export const TIMELINE = {
  /** 裂痕拉長完成，開始往兩邊撕開 */
  open: 450,
  /** 裂縫完全打開 */
  opened: 1150,
  /** 章魚燒從裂縫跳出來 */
  emerge: 1500,
  /** 落地，裂縫開始合上 */
  landed: 2450,
  /** 裂縫合上 */
  closed: 3150,
  /** 被附身：震動、紅光閃爍 */
  possess: 6000,
  /** 完全變身 */
  possessed: 6900,
  /** 衝向螢幕 */
  lunge: 7700,
  /** 撞上螢幕，黑屏 */
  hit: 8180,
  /** 黑屏開始淡出 */
  black: 8900,
  /** 結束 */
  end: 9350,
} as const;

/** 紅光閃爍的間隔；一秒不超過 3 次，避免對光敏感的人不舒服 */
export const FLICKER_MS = 170;

export const RIFT_CENTER = { x: 320, y: 150 } as const;
export const GROUND_Y = 262;

export interface HorrorFrame {
  /** 裂縫的寬、高比例（0 ～ 1）；沒有裂縫時是 null */
  rift: { scaleX: number; scaleY: number } | null;
  /** 章魚燒；還沒出來或已經撞上螢幕時是 null */
  tako: {
    y: number;
    scale: number;
    alpha: number;
    /** 0 = 睜眼、1 = 閉眼 */
    blink: number;
    /** 瞳孔大小，2.3 是正常 */
    pupil: number;
    /** 附身程度：0 = 正常、1 = 完全變身 */
    possessed: number;
    /** 嘴巴張開的程度 */
    mouth: number;
    /** 要不要畫地上的影子 */
    hasShadow: boolean;
  } | null;
  isFlashing: boolean;
  /** 震動幅度（畫面座標的像素） */
  shake: number;
  /** 黑屏的不透明度 */
  black: number;
  isDone: boolean;
}

const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const BLINKS = [3300, 4500];
const BLINK_MS = 180;

function riftAt(t: number): HorrorFrame['rift'] {
  const T = TIMELINE;
  if (t < T.open) return { scaleX: 0.04, scaleY: easeOut(t / T.open) };
  if (t < T.opened) {
    // 撕開時稍微超過再縮回來
    const p = (t - T.open) / (T.opened - T.open);
    return { scaleX: 0.04 + 0.96 * (1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2), scaleY: 1 };
  }
  if (t < T.landed) return { scaleX: 1, scaleY: 1 };
  if (t < T.closed) {
    const p = (t - T.landed) / (T.closed - T.landed);
    return p < 0.6 ? { scaleX: 1 - 0.96 * (p / 0.6), scaleY: 1 } : { scaleX: 0.04, scaleY: 1 - (p - 0.6) / 0.4 };
  }
  return null;
}

const isFlickerOff = (t: number) => Math.floor((t - TIMELINE.possess) / FLICKER_MS) % 2 === 1;

function takoAt(t: number): HorrorFrame['tako'] {
  const T = TIMELINE;
  if (t < T.emerge || t >= T.hit) return null;
  if (t < T.landed) {
    const p = easeOut((t - T.emerge) / (T.landed - T.emerge));
    return {
      y: 150 + (GROUND_Y - 150) * p - Math.sin(p * Math.PI) * 45,
      scale: 0.15 + 0.85 * p,
      alpha: clamp(p * 5),
      blink: 0, pupil: 2.3, possessed: 0, mouth: 0,
      hasShadow: t >= 2000,
    };
  }
  if (t < T.possess) {
    let blink = 0;
    for (const at of BLINKS) {
      const d = t - at;
      if (d >= 0 && d < BLINK_MS) blink = 1 - Math.abs(d - BLINK_MS / 2) / (BLINK_MS / 2);
    }
    return {
      y: GROUND_Y,
      scale: 1 + 0.012 * Math.sin(t * 0.007),
      alpha: 1,
      blink,
      // 發瘋前的預兆：瞳孔慢慢放大
      pupil: 2.3 + 1.8 * clamp((t - 5000) / 600),
      possessed: 0, mouth: 0, hasShadow: true,
    };
  }
  const ramp = clamp((t - T.possess) / (T.possessed - T.possess));
  // 變身途中正常和附身的樣子來回切換
  const possessed = t < T.possessed - 200 && isFlickerOff(t) ? 0 : ramp;
  if (t < T.lunge) {
    return {
      y: GROUND_Y, scale: 1, alpha: 1, blink: 0, pupil: 4, possessed,
      mouth: possessed * (0.6 + 0.15 * Math.sin(t * 0.03)), hasShadow: true,
    };
  }
  const p = clamp((t - T.lunge) / (T.hit - T.lunge));
  return {
    y: GROUND_Y - p * 95,
    scale: 1 + p ** 2.2 * 9.5,
    alpha: 1, blink: 0, pupil: 4, possessed: 1,
    mouth: 1 + p * 0.8,
    hasShadow: false,
  };
}

export function horrorFrame(t: number): HorrorFrame {
  const T = TIMELINE;
  return {
    rift: riftAt(t),
    tako: takoAt(t),
    isFlashing: t >= T.possess && t < T.possessed && isFlickerOff(t),
    shake: t >= T.possess && t < T.lunge ? 5 : t >= T.lunge && t < T.hit + 220 ? 9 : 0,
    black: t < T.hit ? 0 : t < T.black ? 1 : 1 - clamp((t - T.black) / (T.end - T.black)),
    isDone: t >= T.end,
  };
}

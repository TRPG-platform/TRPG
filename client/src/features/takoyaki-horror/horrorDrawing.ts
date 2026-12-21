// 畫附身章魚燒和裂縫（只在測試網站分支）。
// 顏色是食物、怪物本身的顏色，不是介面顏色，所以不放進 tokens.css；用 rgb() 寫在這裡。

type Ctx = CanvasRenderingContext2D;
type Rgb = readonly [number, number, number];

const TAU = Math.PI * 2;
const R = 46;
export const TAKO_RADIUS = R;

const rgb = ([r, g, b]: Rgb, alpha = 1) => `rgb(${r} ${g} ${b} / ${alpha})`;
const mix = (a: Rgb, b: Rgb, t: number) =>
  rgb([0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as unknown as Rgb);
const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));

// 正常 → 附身
const COLOR = {
  crustLight: [[247, 211, 133], [92, 36, 18]],
  crustMid: [[220, 150, 63], [42, 10, 4]],
  crustEdge: [[111, 55, 18], [7, 1, 1]],
  sauceLight: [[116, 57, 26], [26, 5, 3]],
  sauceDark: [[42, 16, 6], [5, 1, 1]],
  mayo: [[251, 245, 228], [184, 171, 146]],
  flakeA: [[227, 180, 138], [74, 42, 30]],
  flakeB: [[207, 150, 112], [74, 42, 30]],
  lid: [[201, 133, 56], [32, 7, 4]],
  irisInner: [[90, 64, 48], [245, 210, 28]],
  irisOuter: [[30, 19, 12], [138, 58, 6]],
  tentacle: [[196, 118, 122], [59, 11, 32]],
  sucker: [[242, 207, 196], [140, 90, 104]],
} satisfies Record<string, readonly [Rgb, Rgb]>;
const tone = (key: keyof typeof COLOR, m: number) => mix(COLOR[key][0], COLOR[key][1], m);

// 固定種子的亂數：每一格畫出來的焦痕、海苔位置都一樣，不會閃
let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const SPOTS = Array.from({ length: 70 }, () => {
  const a = rnd() * TAU;
  const d = Math.sqrt(rnd()) * R;
  return [Math.cos(a) * d, Math.sin(a) * d, 0.8 + rnd() * 2.2, 0.12 + rnd() * 0.3] as const;
});
const SAUCE = Array.from({ length: 31 }, (_, k) => {
  const a = (k / 30) * TAU;
  const r = R * (0.76 + rnd() * 0.12);
  return [Math.cos(a) * r, Math.sin(a) * r * 0.78 - R * 0.27] as const;
});
const NORI = Array.from({ length: 80 }, () => [(rnd() * 2 - 1) * R * 0.85, -R * 0.92 + rnd() * R, 0.7 + rnd() * 1.1, rnd() < 0.5] as const);
const FLAKES = Array.from({ length: 5 }, () => [(rnd() * 2 - 1) * R * 0.5, -R * 0.9 + rnd() * R * 0.6, rnd() * 7, rnd() < 0.5] as const);
const CRACKS = Array.from({ length: 7 }, () => {
  let a = rnd() * TAU;
  let x = Math.cos(a) * R * 0.95;
  let y = Math.sin(a) * R * 0.95;
  const points: Array<[number, number]> = [[x, y]];
  for (let i = 0; i < 5; i += 1) {
    a += Math.PI + (rnd() - 0.5) * 1.4;
    x -= Math.cos(a) * 9;
    y -= Math.sin(a) * 9;
    points.push([x, y]);
  }
  return points;
});
/** 附身後多長出來的眼睛：位置、大小、第幾成附身時睜開 */
const EXTRA_EYES = [[-20, -24, 6.5, 0], [20, -26, 7, 0.15], [0, -36, 5, 0.3], [-34, -4, 4.6, 0.45], [34, -6, 5, 0.5], [-6, -12, 4, 0.6], [12, -10, 4.2, 0.7]] as const;
const VEINS = Array.from({ length: 8 }, () => [rnd() * TAU, 0.5 + rnd() * 0.4] as const);
const TEETH = Array.from({ length: 30 }, () => rnd() * 2 - 1);
const RIFT = [[0, -120], [10, -96], [4, -84], [22, -62], [14, -48], [34, -22], [26, -4], [40, 16], [28, 34], [36, 58], [18, 74], [22, 96], [6, 108], [0, 124], [-6, 106], [-20, 98], [-16, 76], [-36, 60], [-28, 36], [-42, 14], [-26, -2], [-36, -24], [-16, -46], [-24, -60], [-6, -84], [-12, -98]] as const;

interface EyeOptions {
  open: number;
  irisInner: string;
  irisOuter: string;
  pupil: number;
  isSlit: boolean;
  veins: number;
  lid: string;
}

function eye(ctx: Ctx, x: number, y: number, r: number, o: EyeOptions) {
  ctx.save();
  ctx.translate(x, y);
  // 眼窩的陰影
  ctx.fillStyle = 'rgb(30 8 2 / 60%)';
  ctx.beginPath();
  ctx.ellipse(0, 1, r * 1.28, r * 1.15, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.save();
  ctx.clip();
  let g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
  g.addColorStop(0, 'rgb(251 248 242)');
  g.addColorStop(0.7, 'rgb(226 216 202)');
  g.addColorStop(1, 'rgb(143 125 109)');
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  if (o.veins > 0) {
    ctx.strokeStyle = `rgb(170 15 15 / ${o.veins * 0.75})`;
    ctx.lineWidth = Math.max(0.5, r * 0.07);
    for (const [a, l] of VEINS) {
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.quadraticCurveTo(Math.cos(a + 0.3) * r * l * 1.2, Math.sin(a + 0.3) * r * l * 1.2, Math.cos(a) * r * l * 0.8, Math.sin(a) * r * l * 0.8);
      ctx.stroke();
    }
  }
  g = ctx.createRadialGradient(0, 0, r * 0.05, 0, 0, r * 0.56);
  g.addColorStop(0, o.irisInner);
  g.addColorStop(1, o.irisOuter);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.56, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgb(5 2 2)';
  ctx.beginPath();
  if (o.isSlit) ctx.ellipse(0, 0, r * 0.1, r * 0.48, 0, 0, TAU);
  else ctx.arc(0, 0, (o.pupil * r) / 8, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgb(255 255 255 / 90%)';
  ctx.beginPath();
  ctx.arc(-r * 0.25, -r * 0.3, r * 0.17, 0, TAU);
  ctx.fill();
  const closed = 1 - o.open;
  if (closed > 0) {
    ctx.fillStyle = o.lid;
    ctx.beginPath();
    ctx.ellipse(0, -r, r * 1.3, r * 2 * closed, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, r, r * 1.3, r * 0.6 * closed, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

function tentacle(ctx: Ctx, bx: number, by: number, angle: number, length: number, width: number, time: number, offset: number, swing: number, color: string, sucker: string) {
  const N = 22;
  const step = length / N;
  const points: Array<[number, number, number, number]> = [];
  let x = bx;
  let y = by;
  for (let k = 0; k <= N; k += 1) {
    const u = k / N;
    const a = angle + Math.sin(time * 0.006 + offset + u * 3.2) * swing * u;
    points.push([x, y, a, (1 - u) * width + 1.2]);
    x += Math.cos(a) * step;
    y += Math.sin(a) * step;
  }
  const side = (a: number) => [Math.cos(a + Math.PI / 2), Math.sin(a + Math.PI / 2)];
  ctx.beginPath();
  points.forEach(([px, py, a, w], i) => {
    const [nx, ny] = side(a);
    if (i) ctx.lineTo(px + nx * w, py + ny * w);
    else ctx.moveTo(px + nx * w, py + ny * w);
  });
  for (let i = points.length - 1; i >= 0; i -= 1) {
    const [px, py, a, w] = points[i];
    const [nx, ny] = side(a);
    ctx.lineTo(px - nx * w, py - ny * w);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgb(0 0 0 / 35%)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 吸盤
  for (let k = 2; k < N - 1; k += 2) {
    const [px, py, a, w] = points[k];
    const [nx, ny] = side(a);
    ctx.fillStyle = sucker;
    ctx.beginPath();
    ctx.arc(px - nx * w * 0.55, py - ny * w * 0.55, w * 0.32, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgb(60 10 20 / 50%)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
}

function mouth(ctx: Ctx, open: number) {
  if (open < 0.02) return;
  const w = 34 + open * 4;
  const y0 = 20;
  const h = open * 20;
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(-w, y0);
    ctx.quadraticCurveTo(0, y0 - h * 0.8, w, y0);
    ctx.quadraticCurveTo(0, y0 + h * 1.7, -w, y0);
    ctx.closePath();
  };
  ctx.save();
  outline();
  const g = ctx.createRadialGradient(0, y0 + h * 0.3, 1, 0, y0 + h * 0.3, w);
  g.addColorStop(0, 'rgb(122 12 12)');
  g.addColorStop(0.6, 'rgb(42 2 2)');
  g.addColorStop(1, 'rgb(8 0 0)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  const teeth = ctx.createLinearGradient(0, y0 - h, 0, y0 + h);
  teeth.addColorStop(0, 'rgb(244 238 220)');
  teeth.addColorStop(1, 'rgb(168 152 120)');
  ctx.fillStyle = teeth;
  const n = 12;
  for (let i = 0; i < n; i += 1) {
    const x = -w + (i + 0.5) * ((2 * w) / n);
    const q = 1 - (x / w) ** 2;
    const length = (3 + h * 0.45) * (0.5 + q * 0.5);
    const half = (w / n) * 0.9;
    const top = y0 - h * 0.4 * q;
    ctx.beginPath();
    ctx.moveTo(x - half, top - 2);
    ctx.lineTo(x + half, top - 2);
    ctx.lineTo(x + TEETH[i] * 1.5, top + length);
    ctx.closePath();
    ctx.fill();
    const bottom = y0 + h * 0.85 * q;
    ctx.beginPath();
    ctx.moveTo(x - half, bottom + 2);
    ctx.lineTo(x + half, bottom + 2);
    ctx.lineTo(x + TEETH[i + n] * 1.5, bottom - length * 0.85);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgb(20 0 0 / 80%)';
  ctx.lineWidth = 1.5;
  outline();
  ctx.stroke();
}

export interface TakoState {
  blink: number;
  pupil: number;
  possessed: number;
  mouth: number;
}

/** 以 (0, 0) 為球心畫一顆章魚燒；possessed 從 0（正常）到 1（被古神附身） */
export function drawTako(ctx: Ctx, { blink, pupil, possessed: m, mouth: mouthOpen }: TakoState, time: number) {
  const legColor = tone('tentacle', m);
  const sucker = tone('sucker', m);
  // 附身後從身體四周長出來的觸手（畫在球後面）
  if (m > 0) {
    const extra = [[-0.7, -R * 0.7], [Math.PI + 0.7, -R * 0.7], [-1.9, -R * 0.4], [Math.PI + 1.9, -R * 0.4], [-0.1, 0], [Math.PI + 0.1, 0]] as const;
    extra.forEach(([a, dy], i) => tentacle(ctx, Math.cos(a) * R * 0.7, dy + R * 0.2, a, 20 + m * 80, 4 + m * 6, time, i * 1.7, 0.5 + m * 0.9, legColor, sucker));
  }
  [-24, -8, 8, 24].forEach((x, i) => tentacle(ctx, x, R * 0.62, Math.PI / 2 + x / 70, 22 + m * 60, 6 + m * 3, time, i * 1.3, 0.18 + m * 1.1, legColor, sucker));

  // 外皮
  let g = ctx.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
  g.addColorStop(0, tone('crustLight', m));
  g.addColorStop(0.5, tone('crustMid', m));
  g.addColorStop(1, tone('crustEdge', m));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, TAU);
  ctx.clip();
  for (const [x, y, r, a] of SPOTS) {
    ctx.fillStyle = `rgb(90 40 12 / ${a})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  // 醬汁和反光
  ctx.beginPath();
  SAUCE.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  g = ctx.createRadialGradient(-R * 0.3, -R * 0.55, 2, 0, -R * 0.2, R);
  g.addColorStop(0, tone('sauceLight', m));
  g.addColorStop(1, tone('sauceDark', m));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.fillStyle = `rgb(255 236 215 / ${0.36 * (1 - m * 0.7)})`;
  ctx.beginPath();
  ctx.ellipse(-R * 0.32, -R * 0.56, R * 0.3, R * 0.1, -0.45, 0, TAU);
  ctx.fill();
  // 美乃滋
  const zigzag = () => {
    ctx.beginPath();
    ctx.moveTo(-R * 1.05, -R * 0.45);
    for (let j = 1; j <= 6; j += 1) {
      ctx.quadraticCurveTo(-R * 1.05 + (j - 0.5) * R * 0.36, j % 2 ? R * 0.1 : -R * 0.74, -R * 1.05 + j * R * 0.36, j % 2 ? -R * 0.06 : -R * 0.52);
    }
  };
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgb(30 10 4 / 45%)';
  ctx.lineWidth = R * 0.1;
  ctx.save();
  ctx.translate(1.5, 2);
  zigzag();
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = tone('mayo', m);
  ctx.lineWidth = R * 0.085;
  zigzag();
  ctx.stroke();
  // 海苔粉
  for (const [x, y, r, isDark] of NORI) {
    ctx.fillStyle = isDark ? 'rgb(61 122 40)' : 'rgb(95 156 53)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  // 附身後的裂痕，透出紅光
  if (m > 0) {
    ctx.shadowColor = 'rgb(255 60 20 / 90%)';
    ctx.shadowBlur = 6;
    ctx.strokeStyle = `rgb(255 90 30 / ${m})`;
    ctx.lineWidth = 1.4;
    for (const crack of CRACKS) {
      ctx.beginPath();
      crack.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
  ctx.restore();

  // 柴魚片：正常時會隨熱氣飄動
  for (const [x, y, a, isLight] of FLAKES) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.sin(time * 0.004 + a) * 0.35 * (1 - m));
    ctx.scale(1, 1 + Math.sin(time * 0.006 + a) * 0.25 * (1 - m));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(R * 0.15, -R * 0.2, R * 0.35, R * 0.05, R * 0.45, -R * 0.12);
    ctx.bezierCurveTo(R * 0.4, R * 0.1, R * 0.15, R * 0.18, 0, 0);
    ctx.fillStyle = tone(isLight ? 'flakeA' : 'flakeB', m);
    ctx.fill();
    ctx.strokeStyle = `rgb(250 220 190 / ${0.7 * (1 - m)})`;
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.restore();
  }

  // 眼睛
  const lid = tone('lid', m);
  for (const x of [-16, 16]) {
    eye(ctx, x, 12, 8, {
      open: 1 - blink, irisInner: tone('irisInner', m), irisOuter: tone('irisOuter', m),
      pupil, isSlit: m > 0.5, veins: m, lid,
    });
  }
  if (m > 0) {
    for (const [x, y, r, from] of EXTRA_EYES) {
      const open = clamp((m - from) / 0.3);
      if (open > 0) eye(ctx, x, y, r, { open, irisInner: 'rgb(245 210 28)', irisOuter: 'rgb(122 42 4)', pupil: 2, isSlit: true, veins: 1, lid });
    }
  }
  mouth(ctx, mouthOpen);

  // 熱氣
  if (m < 1) {
    ctx.save();
    ctx.globalAlpha = 0.14 * (1 - m);
    ctx.strokeStyle = 'rgb(255 255 255)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    for (let i = 0; i < 3; i += 1) {
      const x0 = -14 + i * 14;
      const s = Math.sin(time * 0.002 + i * 2);
      ctx.beginPath();
      ctx.moveTo(x0, -R - 2);
      ctx.bezierCurveTo(x0 + s * 10, -R - 20, x0 - s * 10, -R - 36, x0 + s * 6, -R - 54 - ((time * 0.02 + i * 15) % 10));
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** 以 (cx, cy) 為中心畫裂縫；scaleX、scaleY 是撕開的程度 */
export function drawRift(ctx: Ctx, cx: number, cy: number, scaleX: number, scaleY: number, time: number) {
  if (scaleX <= 0 || scaleY <= 0) return;
  ctx.save();
  ctx.translate(cx, cy);
  const outline = (sx: number, sy: number) => {
    ctx.beginPath();
    RIFT.forEach(([x, y], i) => (i ? ctx.lineTo(x * sx, y * sy) : ctx.moveTo(x * sx, y * sy)));
    ctx.closePath();
  };
  // 裡面的虛空和流動的暗紫色
  ctx.save();
  ctx.scale(scaleX, scaleY);
  outline(1, 1);
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 120);
  g.addColorStop(0, 'rgb(26 11 42)');
  g.addColorStop(0.5, 'rgb(7 3 12)');
  g.addColorStop(1, 'rgb(2 1 4)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = 'rgb(110 60 170 / 35%)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    for (let k = 0; k <= 20; k += 1) {
      const y = -120 + k * 12;
      const x = Math.sin(k * 0.6 + time * 0.004 + i * 1.6) * 14 * (i % 2 ? 1 : -1);
      if (k) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  // 發光的破碎邊緣（線寬不跟著縮放）
  outline(scaleX, scaleY);
  ctx.shadowColor = 'rgb(190 150 255 / 90%)';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = 'rgb(243 236 255)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.shadowBlur = 0;
  // 上下延伸出去的細裂紋
  if (scaleX > 0.3) {
    ctx.globalAlpha = clamp((scaleX - 0.3) / 0.4);
    ctx.strokeStyle = 'rgb(233 224 247)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -120 * scaleY);
    ctx.lineTo(-14, -146 * scaleY);
    ctx.lineTo(-8, -162 * scaleY);
    ctx.moveTo(0, -120 * scaleY);
    ctx.lineTo(16, -150 * scaleY);
    ctx.moveTo(0, 124 * scaleY);
    ctx.lineTo(18, 150 * scaleY);
    ctx.lineTo(12, 166 * scaleY);
    ctx.moveTo(0, 124 * scaleY);
    ctx.lineTo(-16, 148 * scaleY);
    ctx.stroke();
  }
  ctx.restore();
}

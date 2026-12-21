// 畫一顆擬真的章魚燒（只在測試網站分支）。
// 顏色是食物本身的顏色，不是介面顏色，所以不放進 tokens.css；用 rgb() 寫在這裡。

/** 畫的時候用的半徑；實際大小用 drawImage 縮放 */
export const SPRITE_RADIUS = 48;
/** 圖片邊長：留空間給影子和突出去的柴魚片 */
export const SPRITE_SIZE = Math.ceil(SPRITE_RADIUS * 2.8);
const SCALE = 2;

const between = (min: number, max: number) => min + Math.random() * (max - min);

export function drawTakoyakiSprite(): HTMLCanvasElement {
  const R = SPRITE_RADIUS;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE_SIZE * SCALE;
  const x = canvas.getContext('2d');
  if (!x) return canvas;
  x.scale(SCALE, SCALE);
  x.translate(SPRITE_SIZE / 2, SPRITE_SIZE / 2);

  // 影子
  x.fillStyle = 'rgb(0 0 0 / 40%)';
  x.beginPath();
  x.ellipse(R * 0.12, R * 0.78, R * 0.95, R * 0.32, 0, 0, Math.PI * 2);
  x.fill();

  // 金黃色的外皮
  const crust = x.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
  crust.addColorStop(0, 'rgb(247 211 133)');
  crust.addColorStop(0.5, 'rgb(220 150 63)');
  crust.addColorStop(1, 'rgb(111 55 18)');
  x.fillStyle = crust;
  x.beginPath();
  x.arc(0, 0, R, 0, Math.PI * 2);
  x.fill();

  x.save();
  x.beginPath();
  x.arc(0, 0, R, 0, Math.PI * 2);
  x.clip();

  // 煎出來的焦痕
  for (let i = 0; i < 45; i += 1) {
    const angle = between(0, Math.PI * 2);
    const distance = between(0, R);
    x.fillStyle = `rgb(105 50 18 / ${Math.round(between(12, 35))}%)`;
    x.beginPath();
    x.arc(Math.cos(angle) * distance, Math.sin(angle) * distance, between(0.8, 2.6), 0, Math.PI * 2);
    x.fill();
  }

  // 醬汁：邊緣不規則地蓋住上半部
  x.rotate(between(-0.4, 0.4));
  x.beginPath();
  for (let k = 0; k <= 30; k += 1) {
    const angle = (k / 30) * Math.PI * 2;
    const radius = R * between(0.74, 0.88);
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius * 0.8 - R * 0.25;
    if (k) x.lineTo(px, py);
    else x.moveTo(px, py);
  }
  x.closePath();
  const sauce = x.createRadialGradient(-R * 0.3, -R * 0.55, 2, 0, -R * 0.2, R);
  sauce.addColorStop(0, 'rgb(116 57 26)');
  sauce.addColorStop(1, 'rgb(42 16 6)');
  x.fillStyle = sauce;
  x.fill();

  // 醬汁的反光
  x.fillStyle = 'rgb(255 236 215 / 38%)';
  x.beginPath();
  x.ellipse(-R * 0.32, -R * 0.55, R * 0.3, R * 0.1, -0.45, 0, Math.PI * 2);
  x.fill();

  // 美乃滋：先畫一條影子，再畫白色的線
  const mayo = () => {
    x.beginPath();
    x.moveTo(-R * 1.05, -R * 0.45);
    for (let j = 1; j <= 6; j += 1) {
      x.quadraticCurveTo(-R * 1.05 + (j - 0.5) * R * 0.36, j % 2 ? R * 0.12 : -R * 0.72, -R * 1.05 + j * R * 0.36, j % 2 ? -R * 0.05 : -R * 0.5);
    }
  };
  x.lineCap = 'round';
  x.strokeStyle = 'rgb(40 15 5 / 45%)';
  x.lineWidth = R * 0.1;
  x.save();
  x.translate(1.5, 2);
  mayo();
  x.stroke();
  x.restore();
  x.strokeStyle = 'rgb(251 245 228)';
  x.lineWidth = R * 0.085;
  mayo();
  x.stroke();

  // 海苔粉
  for (let i = 0; i < 70; i += 1) {
    x.fillStyle = Math.random() < 0.5 ? 'rgb(61 122 40)' : 'rgb(95 156 53)';
    x.beginPath();
    x.arc(between(-R * 0.85, R * 0.85), between(-R * 0.9, R * 0.2), between(0.7, 1.6), 0, Math.PI * 2);
    x.fill();
  }
  x.restore();

  // 柴魚片：可以稍微超出球的邊緣
  for (let i = 0; i < 4; i += 1) {
    x.save();
    x.translate(between(-R * 0.5, R * 0.5), between(-R * 0.85, -R * 0.2));
    x.rotate(between(0, Math.PI * 2));
    x.beginPath();
    x.moveTo(0, 0);
    x.bezierCurveTo(R * 0.15, -R * 0.2, R * 0.35, R * 0.05, R * 0.45, -R * 0.12);
    x.bezierCurveTo(R * 0.4, R * 0.1, R * 0.15, R * 0.18, 0, 0);
    x.fillStyle = Math.random() < 0.5 ? 'rgb(227 180 138)' : 'rgb(207 150 112)';
    x.fill();
    x.strokeStyle = 'rgb(250 220 190 / 80%)';
    x.lineWidth = 0.8;
    x.stroke();
    x.restore();
  }
  return canvas;
}

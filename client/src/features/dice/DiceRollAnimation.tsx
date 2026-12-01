import { useEffect, useRef } from 'react';
import { add, diceMeshes, dot, scale, subtract, type Vector } from './diceMeshes';
import type { PreviewDie } from './previewDice';

interface DieModel {
  meshFaces: number;
  result: number;
  label: (face: number) => string;
}

function modelFor({ faces, value }: PreviewDie): DieModel {
  if (diceMeshes.has(faces)) {
    return {
      meshFaces: faces,
      result: value,
      label: (face) => String(faces === 10 ? face % 10 : face),
    };
  }
  // Custom rolls still display the actual result on the landing face.
  return { meshFaces: 20, result: 1, label: (face) => String(((value + face - 2) % faces) + 1) };
}

function rotate([x, y, z]: Vector, [pitch, yaw, roll]: Vector): Vector {
  const sinX = Math.sin(pitch);
  const cosX = Math.cos(pitch);
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const sinZ = Math.sin(roll);
  const cosZ = Math.cos(roll);
  const tiltedY = y * cosX - z * sinX;
  const tiltedZ = y * sinX + z * cosX;
  const turnedX = x * cosY + tiltedZ * sinY;
  return [
    turnedX * cosZ - tiltedY * sinZ,
    turnedX * sinZ + tiltedY * cosZ,
    tiltedZ * cosY - x * sinY,
  ];
}

function drawPips(ctx: CanvasRenderingContext2D, value: number) {
  const points: Array<[number, number]> = [];
  const diagonal = 0.52;
  if (value % 2 === 1) points.push([0, 0]);
  if (value >= 2) points.push([-diagonal, -diagonal], [diagonal, diagonal]);
  if (value >= 4) points.push([-diagonal, diagonal], [diagonal, -diagonal]);
  if (value === 6) points.push([-diagonal, 0], [diagonal, 0]);
  for (const [x, y] of points) {
    ctx.beginPath();
    ctx.arc(x, y, 0.135, 0, 2 * Math.PI);
    ctx.fill();
  }
}

const camera: Vector = [0, 0, 5];

function makeDie(part: DieModel) {
  const mesh = diceMeshes.get(part.meshFaces)!;
  const landing = mesh.find((face) => face.value === part.result)!;
  function align(point: Vector): Vector {
    return [
      dot(point, landing.horizontal),
      dot(point, landing.vertical),
      dot(point, landing.normal),
    ];
  }
  return {
    ...part,
    faces: mesh.map((face) => ({
      ...face,
      vertices: face.vertices.map(align),
      center: align(face.center),
      normal: align(face.normal),
      horizontal: align(face.horizontal),
      vertical: align(face.vertical),
    })),
  };
}

function drawDie(
  ctx: CanvasRenderingContext2D,
  die: ReturnType<typeof makeDie>,
  x: number,
  y: number,
  size: number,
  angles: Vector,
  marks: readonly [string, string],
) {
  function project([px, py, pz]: Vector): [number, number] {
    const perspective = camera[2] / (camera[2] - pz);
    return [x + px * size * perspective, y - py * size * perspective];
  }

  const visibleFaces = die.faces.flatMap((face) => {
    const normal = rotate(face.normal, angles);
    const center = rotate(face.center, angles);
    return dot(normal, subtract(camera, center)) > 0 ? [{ face, normal, center }] : [];
  });
  visibleFaces.sort((a, b) => a.center[2] - b.center[2]);

  for (const { face, normal, center } of visibleFaces) {
    const points = face.vertices.map((point) => project(rotate(point, angles)));
    const [cx, cy] = project(center);
    const light = Math.max(0, dot(normal, [-0.45, 0.65, 0.6]));
    const tone = 23 + 24 * light;
    const gradient = ctx.createLinearGradient(
      cx - size / 2,
      cy - size / 2,
      cx + size / 2,
      cy + size / 2,
    );
    gradient.addColorStop(0, `hsl(286 37% ${tone + 9}%)`);
    gradient.addColorStop(0.6, `hsl(285 42% ${tone}%)`);
    gradient.addColorStop(1, `hsl(291 45% ${tone - 8}%)`);

    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = `hsl(289 34% ${tone + 15}% / 75%)`;
    ctx.lineWidth = die.meshFaces === 100 ? 0.55 : Math.max(0.65, size * 0.015);
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (size < 11) continue;
    ctx.save();
    ctx.clip();
    const right = project(add(center, scale(rotate(face.horizontal, angles), face.markSize)));
    const down = project(subtract(center, scale(rotate(face.vertical, angles), face.markSize)));
    ctx.transform(right[0] - cx, right[1] - cy, down[0] - cx, down[1] - cy, cx, cy);
    ctx.fillStyle = light > 0.2 ? marks[0] : marks[1];
    if (die.meshFaces === 6) {
      drawPips(ctx, face.value);
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Render text at a normal font size and scale it into the face.
      ctx.scale(0.01, 0.01);
      ctx.font = '700 124px Georgia, serif';
      ctx.fillText(die.label(face.value), 0, 6, 164);
    }
    ctx.restore();
  }
}

function paint(
  ctx: CanvasRenderingContext2D,
  die: ReturnType<typeof makeDie>,
  width: number,
  height: number,
  progress: number,
  marks: readonly [string, string],
) {
  ctx.clearRect(0, 0, width, height);
  const radius = Math.min(width * 0.23, height * 0.32);
  const remaining = (1 - progress) ** 2;
  const bounce = Math.abs(Math.sin(progress * Math.PI * 2.4 + 0.7)) * remaining;
  const spherical = die.meshFaces === 100;
  const size = radius * (spherical ? 1.16 : 1);
  const x = width / 2 - remaining * size * 1.8;
  const centerY = height / 2;
  const spin = remaining * 6;
  const angles: Vector = [
    (spherical ? 0.07 : 0.35) + spin * 1.65,
    (spherical ? -0.09 : -0.41) + spin * 1.12,
    -0.07 + spin * 0.82,
  ];

  ctx.beginPath();
  ctx.ellipse(
    x,
    centerY + size * (spherical ? 0.9 : 0.72),
    size * 0.89,
    size * 0.21,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = `rgb(11 6 15 / ${0.54 - bounce * 0.3})`;
  ctx.fill();
  drawDie(ctx, die, x, centerY - bounce * size * 0.9, size, angles, marks);
}

export default function DiceRollAnimation({
  die,
  count,
  onComplete,
}: {
  die: PreviewDie;
  count: number;
  onComplete: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = canvas.current;
    const ctx = surface?.getContext('2d');
    if (!surface || !ctx) {
      const timeout = window.setTimeout(onComplete, 0);
      return () => window.clearTimeout(timeout);
    }

    const tokens = getComputedStyle(surface);
    const marks = [
      tokens.getPropertyValue('--color-accent-gold').trim(),
      tokens.getPropertyValue('--color-primary-light').trim(),
    ] as const;
    const model = makeDie(modelFor(die));
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rollDuration = reducedMotion ? 0 : 1120;
    const duration = rollDuration + (reducedMotion ? 450 : 1050);
    const start = performance.now();
    let frame: number;

    function tick(now: number) {
      if (!ctx || !surface) return;
      const width = surface.clientWidth;
      const height = surface.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelsWide = Math.round(width * ratio);
      const pixelsHigh = Math.round(height * ratio);
      if (surface.width !== pixelsWide || surface.height !== pixelsHigh) {
        surface.width = pixelsWide;
        surface.height = pixelsHigh;
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const elapsed = now - start;
      paint(
        ctx,
        model,
        width,
        height,
        rollDuration ? Math.min(1, elapsed / rollDuration) : 1,
        marks,
      );
      if (elapsed < duration) frame = requestAnimationFrame(tick);
      else onComplete();
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [die, onComplete]);

  return (
    <div className="dice-demo" aria-hidden="true">
      <canvas ref={canvas} className="dice-demo__canvas" />
      <span className="dice-demo__label">×{count}</span>
    </div>
  );
}

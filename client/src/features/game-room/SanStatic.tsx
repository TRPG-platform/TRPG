import { useEffect, useRef } from 'react';

const FRAME_INTERVAL = 45;
const PIXEL_SIZE = 2;
const MAX_WIDTH = 1280;
const MAX_HEIGHT = 720;

export default function SanStatic() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = canvas.current;
    if (!surface || !surface.clientWidth || !surface.clientHeight) return;
    const context = surface.getContext('2d');
    if (!context) return;

    const width = Math.min(MAX_WIDTH, Math.ceil(surface.clientWidth / PIXEL_SIZE));
    const height = Math.min(MAX_HEIGHT, Math.ceil(surface.clientHeight / PIXEL_SIZE));
    surface.width = width;
    surface.height = height;

    const frame = context.createImageData(width, height);
    const pixels = frame.data;
    const brightness = new Float32Array(width * height);
    for (let row = 0; row < height; row += 1) {
      const y = (2 * row + 1) / height - 1.08;
      for (let column = 0; column < width; column += 1) {
        const x = (2 * column + 1) / width - 1;
        const radius = 0.75 * x * x + 0.84 * y * y;
        brightness[row * width + column] = Math.max(0.025, 1 - radius ** 1.55);
      }
    }

    let request = 0;
    let lastFrame = -Infinity;
    const draw = (now: number) => {
      if (now - lastFrame >= FRAME_INTERVAL) {
        lastFrame = now;
        for (let index = 0; index < brightness.length; index += 1) {
          const pixel = index * 4;
          const shade = (34 + 46 * (Math.random() + Math.random())) * brightness[index];
          pixels[pixel] = shade;
          pixels[pixel + 1] = shade;
          pixels[pixel + 2] = shade;
          pixels[pixel + 3] = 255;
        }
        context.putImageData(frame, 0, 0);
      }
      request = window.requestAnimationFrame(draw);
    };
    draw(performance.now());
    return () => window.cancelAnimationFrame(request);
  }, []);

  return <canvas ref={canvas} className="game-room__san-static" aria-hidden="true" />;
}

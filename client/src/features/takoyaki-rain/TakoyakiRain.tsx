import { useEffect, useRef } from 'react';
import { FILL_MS, IDLE_MS, POP_MS, takoyakiLayout, type TakoyakiBall } from './takoyakiLayout';
import { SPRITE_RADIUS, SPRITE_SIZE, drawTakoyakiSprite } from './takoyakiSprite';
import './TakoyakiRain.css';

// 測試網站的彩蛋（只在測試網站分支 codex/team-integration-1214，不進 dev）：
// 任何頁面閒置 10 秒，章魚燒會一顆一顆快速填滿螢幕；滑鼠、鍵盤、觸控、捲動任一動作就淡出消失並重新計時。

const ACTIVITY_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
const FADE_MS = 400;
const VARIANTS = 8;

/** 彈出來時稍微超過再縮回去 */
function popScale(t: number): number {
  const c = 1.7;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
}

export default function TakoyakiRain() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let sprites: HTMLCanvasElement[] = [];
    let balls: TakoyakiBall[] = [];
    let isShowing = false;
    let lastActivity = performance.now();
    let startedAt = 0;
    let frame = 0;
    let fadeTimer: number | undefined;

    const draw = (now: number) => {
      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const elapsed = isReducedMotion ? Infinity : now - startedAt;
      for (const ball of balls) {
        const t = (elapsed - ball.delay) / POP_MS;
        if (t <= 0) continue;
        const scale = (t < 1 ? popScale(t) : 1) * (ball.radius / SPRITE_RADIUS);
        ctx.save();
        ctx.translate(ball.x, ball.y);
        ctx.rotate(ball.rotation);
        ctx.scale(scale, scale);
        ctx.drawImage(sprites[ball.variant], -SPRITE_SIZE / 2, -SPRITE_SIZE / 2, SPRITE_SIZE, SPRITE_SIZE);
        ctx.restore();
      }
      // 全部出來以後畫面就固定不動，不再一直重畫
      if (elapsed < FILL_MS + POP_MS) frame = requestAnimationFrame(draw);
    };

    const show = () => {
      if (!sprites.length) sprites = Array.from({ length: VARIANTS }, drawTakoyakiSprite);
      window.clearTimeout(fadeTimer);
      const width = window.innerWidth;
      const height = window.innerHeight;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      balls = takoyakiLayout(width, height, Math.random, VARIANTS);
      isShowing = true;
      startedAt = performance.now();
      canvas.classList.add('is-visible');
      frame = requestAnimationFrame(draw);
    };

    const hide = () => {
      if (!isShowing) return;
      isShowing = false;
      cancelAnimationFrame(frame);
      canvas.classList.remove('is-visible');
      fadeTimer = window.setTimeout(() => {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }, FADE_MS);
    };

    const onActivity = () => {
      lastActivity = performance.now();
      hide();
    };
    // 切到別的分頁再回來也算有動作，不會一回來就被章魚燒蓋住
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onActivity();
    };

    for (const type of ACTIVITY_EVENTS) window.addEventListener(type, onActivity, { capture: true, passive: true });
    window.addEventListener('resize', onActivity);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(() => {
      if (!isShowing && document.visibilityState === 'visible' && performance.now() - lastActivity >= IDLE_MS) show();
    }, 500);

    return () => {
      for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, onActivity, { capture: true });
      window.removeEventListener('resize', onActivity);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
      window.clearTimeout(fadeTimer);
      cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvasRef} className="takoyaki-rain" aria-hidden="true" />;
}

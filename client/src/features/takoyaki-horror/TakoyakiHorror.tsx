import { useEffect, useRef } from 'react';
import { GROUND_Y, IDLE_MS, RIFT_CENTER, horrorFrame } from './horrorTimeline';
import { TAKO_RADIUS, drawRift, drawTako } from './horrorDrawing';
import './TakoyakiHorror.css';

// 測試網站的彩蛋（只在測試網站分支 codex/team-integration-1214，不進 dev）：
// 任何頁面閒置 10 秒，畫面裂開，一顆章魚燒走出來盯著你看，接著被古神附身衝過來，然後黑屏。
// 滑鼠、鍵盤、觸控、捲動任一動作就立刻淡出消失並重新計時。

const ACTIVITY_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
const FADE_MS = 300;
/** 畫面座標的大小：依螢幕高度等比放大、水平置中 */
const VIEW_WIDTH = 640;
const VIEW_HEIGHT = 360;

export default function TakoyakiHorror() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    // 有閃光和突然驚嚇，開了「減少動態效果」的人就不播
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let isPlaying = false;
    let lastActivity = performance.now();
    let startedAt = 0;
    let frame = 0;
    let fadeTimer: number | undefined;

    const clear = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    const draw = (now: number) => {
      const t = now - startedAt;
      const state = horrorFrame(t);
      if (state.isDone) {
        stop();
        return;
      }
      const dpr = window.devicePixelRatio || 1;
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      clear();
      const k = height / VIEW_HEIGHT;
      const shakeX = (Math.random() * 2 - 1) * state.shake;
      const shakeY = (Math.random() * 2 - 1) * state.shake;
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ((width - VIEW_WIDTH * k) / 2 + shakeX * k), dpr * shakeY * k);
      if (state.rift) drawRift(ctx, RIFT_CENTER.x, RIFT_CENTER.y, state.rift.scaleX, state.rift.scaleY, t);
      if (state.tako) {
        const { tako } = state;
        if (tako.hasShadow) {
          ctx.fillStyle = `rgb(0 0 0 / ${0.4 * tako.alpha})`;
          ctx.beginPath();
          ctx.ellipse(RIFT_CENTER.x, GROUND_Y + TAKO_RADIUS + 6, TAKO_RADIUS * 1.05, TAKO_RADIUS * 0.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.save();
        ctx.globalAlpha = tako.alpha;
        ctx.translate(RIFT_CENTER.x, tako.y);
        ctx.scale(tako.scale, tako.scale);
        drawTako(ctx, tako, t);
        ctx.restore();
      }
      // 紅光和黑屏蓋滿整個螢幕
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (state.isFlashing) {
        ctx.fillStyle = `rgb(140 10 20 / ${0.25 + 0.25 * Math.random()})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      if (state.black > 0) {
        ctx.fillStyle = `rgb(0 0 0 / ${state.black})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      frame = requestAnimationFrame(draw);
    };

    const play = () => {
      window.clearTimeout(fadeTimer);
      isPlaying = true;
      startedAt = performance.now();
      canvas.classList.add('is-visible');
      frame = requestAnimationFrame(draw);
    };

    /** 停止播放：播完或有人動了滑鼠鍵盤 */
    function stop() {
      if (!isPlaying) return;
      isPlaying = false;
      cancelAnimationFrame(frame);
      canvas?.classList.remove('is-visible');
      fadeTimer = window.setTimeout(clear, FADE_MS);
      lastActivity = performance.now();
    }

    const onActivity = () => {
      lastActivity = performance.now();
      stop();
    };
    // 切到別的分頁再回來也算有動作，不會一回來就被嚇
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onActivity();
      else stop();
    };

    for (const type of ACTIVITY_EVENTS) window.addEventListener(type, onActivity, { capture: true, passive: true });
    window.addEventListener('resize', onActivity);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(() => {
      if (!isPlaying && document.visibilityState === 'visible' && performance.now() - lastActivity >= IDLE_MS) play();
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

  return <canvas ref={canvasRef} className="takoyaki-horror" aria-hidden="true" />;
}

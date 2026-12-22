import { useEffect, useRef } from 'react';
import { useEasterEggSetting } from '../../data/easterEggPreference';
import { useBackgroundMusicSetting, useBackgroundMusicVolume } from '../../data/musicPreference';
import { VIDEO_HEIGHT, VIDEO_WIDTH, nextAction, soundVolume, type VoidState } from './voidRules';
import { createVoidPainter } from './voidPainter';
import videoUrl from './takoyaki-void.mp4';
import './TakoyakiVoid.css';

// 測試網站的彩蛋（只在測試網站分支 codex/team-integration-1214，不進 dev）：
// 任何頁面閒置 10 秒，章魚燒人瞬間移動到畫面中央，拉下眼罩、展開「無量空處」，前端程式碼灌滿螢幕後黑屏。
// 滑鼠、鍵盤、觸控、捲動任一動作就立刻淡出消失並重新計時。
// 帳號設定的「閒置彩蛋」關掉就完全不會出現，也不會下載影片。
// 畫面是事先算好的影片，用 WebGL 去背後疊在目前的頁面上，組員的電腦不用即時算 3D。

const ACTIVITY_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
const FADE_MS = 300;

export default function TakoyakiVoid() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isOn = useEasterEggSetting();
  const isMusicOn = useBackgroundMusicSetting();
  const musicVolume = useBackgroundMusicVolume();
  const volumeRef = useRef(0);

  useEffect(() => {
    volumeRef.current = soundVolume(isMusicOn, musicVolume);
  }, [isMusicOn, musicVolume]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // 有閃光和快速移動的文字，開了「減少動態效果」的人就不播
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const painter = createVoidPainter(canvas);
    if (!painter) return;

    const video = document.createElement('video');
    video.playsInline = true;
    const download = new AbortController();
    let objectUrl: string | undefined;
    let videoState: VoidState['video'] = 'none';
    let isPlaying = false;
    let lastActivity = performance.now();
    let frame = 0;
    let fadeTimer: number | undefined;

    // 整支下載完再播，網路慢時不會播到一半卡住
    const load = async () => {
      videoState = 'loading';
      try {
        const response = await fetch(videoUrl, { signal: download.signal });
        if (!response.ok) throw new Error(`影片下載失敗（${response.status}）`);
        objectUrl = URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: 'video/mp4' }));
        if (download.signal.aborted) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        video.src = objectUrl;
        videoState = 'ready';
      } catch {
        // 只是彩蛋，下載不到就不播，不打擾使用者
        videoState = 'failed';
      }
    };

    const draw = () => {
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) painter.paint(video);
      frame = requestAnimationFrame(draw);
    };

    const play = async () => {
      window.clearTimeout(fadeTimer);
      isPlaying = true;
      painter.clear();
      video.currentTime = 0;
      video.volume = volumeRef.current;
      video.muted = volumeRef.current === 0;
      canvas.classList.add('is-visible');
      frame = requestAnimationFrame(draw);
      try {
        await video.play();
      } catch (error) {
        // 使用者還沒點過頁面時，瀏覽器不准有聲音：改成靜音播放
        if (!isPlaying || !(error instanceof DOMException) || error.name !== 'NotAllowedError') return;
        video.muted = true;
        await video.play().catch(() => stop());
      }
    };

    /** 停止播放：播完或有人動了滑鼠鍵盤 */
    function stop() {
      if (!isPlaying) return;
      isPlaying = false;
      cancelAnimationFrame(frame);
      video.pause();
      canvas?.classList.remove('is-visible');
      fadeTimer = window.setTimeout(() => painter?.clear(), FADE_MS);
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
    const onError = () => {
      videoState = 'failed';
      stop();
    };

    video.addEventListener('ended', stop);
    video.addEventListener('error', onError);
    for (const type of ACTIVITY_EVENTS) window.addEventListener(type, onActivity, { capture: true, passive: true });
    window.addEventListener('resize', onActivity);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(() => {
      const action = nextAction({
        idleMs: performance.now() - lastActivity,
        isVisible: document.visibilityState === 'visible',
        isPlaying,
        video: videoState,
      });
      if (action === 'load') void load();
      if (action === 'play') void play();
    }, 500);

    return () => {
      isPlaying = false;
      download.abort();
      video.removeEventListener('ended', stop);
      video.removeEventListener('error', onError);
      video.pause();
      video.removeAttribute('src');
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, onActivity, { capture: true });
      window.removeEventListener('resize', onActivity);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
      window.clearTimeout(fadeTimer);
      cancelAnimationFrame(frame);
    };
  }, [isOn]);

  if (!isOn) return null;

  return <canvas ref={canvasRef} className="takoyaki-void" width={VIDEO_WIDTH} height={VIDEO_HEIGHT} aria-hidden="true" />;
}

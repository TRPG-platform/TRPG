import { useEffect, useRef } from 'react';
import { useEasterEggSetting } from '../../data/easterEggPreference';
import { useBackgroundMusicSetting, useBackgroundMusicVolume } from '../../data/musicPreference';
import { VIDEO_HEIGHT, VIDEO_WIDTH, nextAction, pickDomain, soundVolume, type Domain, type VoidState } from './voidRules';
import { createVoidPainter } from './voidPainter';
import { createShrineAct } from './shrineAct';
import voidUrl from './takoyaki-void.mp4';
import shrineUrl from './takoyaki-shrine.mp4';
import mermaidUrl from './takoyaki-mermaid.mp4';
import crewUrl from './takoyaki-crew.mp4';
import './TakoyakiVoid.css';

// 測試網站的彩蛋（只在測試網站分支 codex/team-integration-1214，不進 dev）：
// 任何頁面閒置 10 秒，章魚燒人就會跑出來，四種隨機出現：
// - 無量空處：拉下眼罩，前端程式碼灌滿螢幕後黑屏。
// - 伏魔御廚子：把目前的頁面切成碎片，露出後面的廟，最後被火焰吞掉（切頁面的部分在 shrineAct.ts）。
// - 美人魚演唱會：海水淹過頁面，三位章魚燒美人魚合唱，最後泡泡蓋滿螢幕後黑屏。
// - 章魚燒海賊團：海水淹過頁面，十位船員輪流跳下船出招，最後大合照，圓圈縮起來回到原本的頁面。
// 滑鼠、鍵盤、觸控、捲動任一動作就立刻淡出消失並重新計時。
// 帳號設定的「閒置彩蛋」關掉就完全不會出現，也不會下載影片。
// 畫面是事先算好的影片，用 WebGL 去背後疊在目前的頁面上，組員的電腦不用即時算 3D。

const ACTIVITY_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
const FADE_MS = 300;
const VIDEO_URLS: Record<Domain, string> = { void: voidUrl, shrine: shrineUrl, mermaid: mermaidUrl, crew: crewUrl };

export default function TakoyakiVoid() {
  const hostRef = useRef<HTMLDivElement>(null);
  const dimRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const shardsRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isOn = useEasterEggSetting();
  const isMusicOn = useBackgroundMusicSetting();
  const musicVolume = useBackgroundMusicVolume();
  const volumeRef = useRef(0);

  useEffect(() => {
    volumeRef.current = soundVolume(isMusicOn, musicVolume);
  }, [isMusicOn, musicVolume]);

  useEffect(() => {
    const host = hostRef.current;
    const dim = dimRef.current;
    const back = backRef.current;
    const shards = shardsRef.current;
    const canvas = canvasRef.current;
    if (!host || !dim || !back || !shards || !canvas) return;
    // 有閃光和快速移動的文字，開了「減少動態效果」的人就不播
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const painter = createVoidPainter(canvas);
    if (!painter) return;
    const shrine = createShrineAct({ dim, back, shards });

    const video = document.createElement('video');
    video.playsInline = true;
    const download = new AbortController();
    // 下載過的留著，同一支再出現時不用重抓
    const objectUrls: Partial<Record<Domain, string>> = {};
    let domain = pickDomain(Math.random());
    let videoState: VoidState['video'] = 'none';
    let isPlaying = false;
    let lastActivity = performance.now();
    let frame = 0;
    let fadeTimer: number | undefined;

    // 整支下載完再播，網路慢時不會播到一半卡住
    const load = async () => {
      videoState = 'loading';
      try {
        let url = objectUrls[domain];
        if (!url) {
          const response = await fetch(VIDEO_URLS[domain], { signal: download.signal });
          if (!response.ok) throw new Error(`影片下載失敗（${response.status}）`);
          const data = await response.arrayBuffer();
          if (download.signal.aborted) return;
          url = URL.createObjectURL(new Blob([data], { type: 'video/mp4' }));
          objectUrls[domain] = url;
        }
        video.src = url;
        videoState = 'ready';
      } catch {
        // 只是彩蛋，下載不到就不播，不打擾使用者
        videoState = 'failed';
      }
    };

    const clear = () => {
      painter.clear();
      shrine.clear();
      if (typeof host.hidePopover === 'function') host.hidePopover();
    };

    const draw = () => {
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        painter.paint(video);
        if (domain === 'shrine') shrine.update(video);
      }
      frame = requestAnimationFrame(draw);
    };

    const play = async () => {
      window.clearTimeout(fadeTimer);
      isPlaying = true;
      clear();
      // popover 會放到最上層，連用 showModal() 開的視窗都蓋得住；舊瀏覽器沒有就靠 z-index
      if (typeof host.showPopover === 'function') host.showPopover();
      video.currentTime = 0;
      video.volume = volumeRef.current;
      video.muted = volumeRef.current === 0;
      host.classList.add('is-visible');
      if (domain === 'shrine') shrine.prepare();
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
      host?.classList.remove('is-visible');
      fadeTimer = window.setTimeout(clear, FADE_MS);
      lastActivity = performance.now();
      // 重新抽下一支，下次閒置時才載入
      domain = pickDomain(Math.random());
      videoState = 'none';
    }

    const onActivity = (event?: Event) => {
      // 複製頁面碎片時還原捲動位置也會觸發 scroll，那不是使用者動的
      if (event?.target instanceof Node && host.contains(event.target)) return;
      lastActivity = performance.now();
      stop();
    };
    // 切到別的分頁再回來也算有動作，不會一回來就被嚇
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onActivity();
      else stop();
    };
    const onError = () => {
      stop();
      videoState = 'failed';
    };

    video.addEventListener('ended', stop);
    video.addEventListener('error', onError);
    for (const type of ACTIVITY_EVENTS) window.addEventListener(type, onActivity, { capture: true, passive: true });
    window.addEventListener('resize', onActivity);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(() => {
      const action = nextAction({
        idleMs: performance.now() - lastActivity,
        // 玩「攻擊網站」時不跳出來
        isVisible: document.visibilityState === 'visible' && !document.documentElement.classList.contains('is-attacking-site'),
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
      for (const url of Object.values(objectUrls)) URL.revokeObjectURL(url);
      shrine.clear();
      for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, onActivity, { capture: true });
      window.removeEventListener('resize', onActivity);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
      window.clearTimeout(fadeTimer);
      cancelAnimationFrame(frame);
    };
  }, [isOn]);

  if (!isOn) return null;

  return (
    <div ref={hostRef} className="takoyaki-void" popover="manual" aria-hidden="true" inert>
      <div ref={dimRef} className="takoyaki-void__layer takoyaki-void__dim" />
      <canvas ref={backRef} className="takoyaki-void__layer" width={VIDEO_WIDTH} height={VIDEO_HEIGHT} />
      <div ref={shardsRef} className="takoyaki-void__layer takoyaki-void__shards" />
      <canvas ref={canvasRef} className="takoyaki-void__layer" width={VIDEO_WIDTH} height={VIDEO_HEIGHT} />
    </div>
  );
}

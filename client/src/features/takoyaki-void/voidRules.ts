// 測試網站彩蛋（無量空處、伏魔御廚子、美人魚演唱會、章魚燒海賊團）的規則（只在測試網站分支 codex/team-integration-1214，不進 dev）。
// 純計算，方便測試播哪一支、什麼時候下載、什麼時候播放、要多大聲。

/** 閒置多久後開始下載影片（前三支約 5 ～ 8 MB，章魚燒海賊團比較長，約 25 MB；沒有閒置的人不會下載） */
export const LOAD_IDLE_MS = 4_000;
/** 閒置多久後出現 */
export const IDLE_MS = 10_000;

/** 一格畫面的大小；影片把顏色、透明度（伏魔御廚子還有後面的廟）上下疊在一起 */
export const VIDEO_WIDTH = 1280;
export const VIDEO_HEIGHT = 720;

const DOMAINS = ['void', 'shrine', 'mermaid', 'crew'] as const;
export type Domain = (typeof DOMAINS)[number];

/** 每次出現前隨機挑一支，機會一樣；random 是 0 以上、未滿 1 */
export function pickDomain(random: number): Domain {
  return DOMAINS[Math.floor(random * DOMAINS.length)] ?? 'void';
}

export interface VoidState {
  idleMs: number;
  /** 分頁是否正在被看著 */
  isVisible: boolean;
  isPlaying: boolean;
  /** 影片還沒下載、下載中、可以播了、下載失敗 */
  video: 'none' | 'loading' | 'ready' | 'failed';
}

/** 現在該做什麼：什麼都不做、開始下載、開始播放 */
export function nextAction({ idleMs, isVisible, isPlaying, video }: VoidState): 'none' | 'load' | 'play' {
  if (!isVisible || isPlaying) return 'none';
  if (video === 'none' && idleMs >= LOAD_IDLE_MS) return 'load';
  if (video === 'ready' && idleMs >= IDLE_MS) return 'play';
  return 'none';
}

/**
 * 音量（0 ～ 1）跟著帳號設定的背景音樂：關掉或調到 0 就靜音。
 * 台詞要比背景音樂大聲才聽得清楚，所以是音樂音量的兩倍。
 */
export function soundVolume(isMusicOn: boolean, musicVolume: number): number {
  return isMusicOn ? Math.min(1, (musicVolume / 100) * 2) : 0;
}

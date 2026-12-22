// 「伏魔御廚子」在影片以外要做的事（只在測試網站分支）：頁面變暗、切開、掉落，露出後面的廟。
import { VIDEO_HEIGHT, VIDEO_WIDTH } from './voidRules';
import { createPageShards } from './pageShards';
import { BLACK_MS, CUT_MS, FALLEN_MS, PAINT_GAP_MS, PAINT_MS, VIDEO_START_MS, pageDim } from './shrineTimeline';

export interface ShrineLayers {
  dim: HTMLElement;
  back: HTMLCanvasElement;
  shards: HTMLElement;
}

export interface ShrineAct {
  /** 播放前先複製頁面；內容多的頁面要將近一秒，這時畫面上什麼都還沒出現，看不出停頓 */
  prepare: () => void;
  /** 影片每畫一格就跟著更新 */
  update: (video: HTMLVideoElement) => void;
  clear: () => void;
}

export function createShrineAct({ dim, back, shards }: ShrineLayers): ShrineAct {
  const page = createPageShards(shards);
  const context = back.getContext('2d');
  let nextPaintAt = PAINT_MS;

  const clear = () => {
    page.clear();
    nextPaintAt = PAINT_MS;
    dim.style.opacity = '0';
    context?.clearRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
  };

  return {
    prepare: page.build,
    update(video) {
      const time = VIDEO_START_MS + video.currentTime * 1000;
      dim.style.opacity = String(pageDim(time));
      if (time >= BLACK_MS) {
        clear();
        return;
      }
      if (time < CUT_MS) {
        if (time >= nextPaintAt) {
          page.paintNext();
          nextPaintAt = time + PAINT_GAP_MS;
        }
        return;
      }
      // 影片最下面三分之一是廟
      context?.drawImage(video, 0, VIDEO_HEIGHT * 2, VIDEO_WIDTH, VIDEO_HEIGHT, 0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
      if (time < FALLEN_MS) page.show(time);
      else page.clear();
    },
    clear,
  };
}

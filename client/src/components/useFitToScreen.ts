import { useLayoutEffect, useRef } from 'react';

/** 設計稿的畫面大小（Figma TV 系列）。整頁以這個大小排版，再等比例縮放到使用者的視窗。 */
const DESIGN_WIDTH = 1280;
const DESIGN_HEIGHT = 720;
/** 視窗寬度小於這個值（手機、窄視窗）不縮放，維持原本的窄版排版和整頁捲動。和 TopNav 的窄版斷點一致。 */
const MIN_FIT_WIDTH = 761;

/**
 * 依使用者的視窗大小，把整頁等比例縮放成剛好一個畫面（#292）。
 *
 * - 縮放比例 = min(視窗寬 ÷ 1280, 視窗高 ÷ 720)，大螢幕放大、小螢幕縮小，文字和按鈕一起縮放。
 * - 用 CSS `zoom`（不是 transform），版面會照縮放後的大小重新排，position: fixed 的視窗仍然蓋滿整個畫面。
 * - 同時在元素上設定 `--fit-scale`。CSS 的 vh／dvh 不會跟著 zoom 調整，
 *   整頁高度要寫成 `calc(100dvh / var(--fit-scale, 1))`；間距改用容器單位（cqh、cqw）。
 * - 媒體查詢看的是實際視窗寬度，不是縮放後的寬度。
 * - 視窗大小改變時自動重算；離開頁面時清掉設定。
 *
 * 用法：`const fitRef = useFitToScreen<HTMLDivElement>();`，再把 `ref={fitRef}` 放在頁面最外層。
 */
export function useFitToScreen<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    function clear(target: T) {
      target.style.removeProperty('zoom');
      target.style.removeProperty('--fit-scale');
    }

    function fit() {
      if (!element) return;
      const { innerWidth: width, innerHeight: height } = window;
      if (width < MIN_FIT_WIDTH) {
        clear(element);
        return;
      }
      const scale = Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
      element.style.setProperty('zoom', String(scale));
      element.style.setProperty('--fit-scale', String(scale));
    }

    fit();
    window.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('resize', fit);
      clear(element);
    };
  }, []);

  return ref;
}

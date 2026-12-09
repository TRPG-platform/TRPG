import { useCallback, useEffect, useRef, useState } from 'react';

/** 翻一頁的時間（毫秒），要和 CharactersPage.css 的 .page-leaf 動畫時間相同。 */
export const FLIP_MS = 640;

/**
 * 紙側立的時間點：CSS 的轉動在 85% 時完成，又是 ease-in-out，轉到 90° 正好在一半，也就是 42.5%。
 * 太早換，紙還沒蓋到的那一頁會先跳成新內容；太晚換，紙翻開後會露出還沒換的舊內容。
 */
const SWAP_AT_MS = FLIP_MS * 0.425;

export type FlipDirection = 'forward' | 'backward';

/**
 * 筆記本翻頁特效（假翻頁）：一張空白紙沿書脊翻過去，翻到一半（紙側立、看不到）時才真正換分頁，
 * 所以畫面上永遠只有一份表單。往後面的分頁往左翻，往前面的分頁往右翻。
 * 使用者開了「減少動態效果」時直接換頁，不翻。
 *
 * 所有換分頁都要走 turnTo，它才知道目前要翻到哪一頁、該往哪邊翻。
 */
export function usePageFlip<T extends string>(
  order: readonly T[],
  initial: T,
  setTab: (next: T) => void,
) {
  const [flip, setFlip] = useState<{ direction: FlipDirection; id: number } | null>(null);
  const targetRef = useRef(initial);
  const timerRef = useRef<number | undefined>(undefined);
  const flipIdRef = useRef(0);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const turnTo = useCallback(
    (next: T) => {
      const from = targetRef.current;
      if (next === from) return;
      targetRef.current = next;
      window.clearTimeout(timerRef.current);

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setTab(next);
        return;
      }
      flipIdRef.current += 1;
      setFlip({
        direction: order.indexOf(next) > order.indexOf(from) ? 'forward' : 'backward',
        id: flipIdRef.current,
      });
      timerRef.current = window.setTimeout(() => setTab(next), SWAP_AT_MS);
    },
    [order, setTab],
  );

  const endFlip = useCallback(() => setFlip(null), []);

  return { flip, turnTo, endFlip };
}

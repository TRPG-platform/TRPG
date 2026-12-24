import { useCallback, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { isMotionReduced } from '../../data/motionPreference';

/** 一次最多翻幾張紙：跳好幾個分頁時連翻，但不會無限多。 */
const MAX_LEAVES = 4;

export type FlipDirection = 'forward' | 'backward';
export type PageSide = 'left' | 'right';

/** 某一頁當下畫面的複製品，只用來看，不能操作。 */
export interface PageSnapshot {
  node: HTMLElement;
  /** 捲動位置要放進畫面之後才能設定。 */
  restoreScroll: () => void;
}

export interface PageFlip {
  id: number;
  direction: FlipDirection;
  /** 要翻幾張紙。 */
  leaves: number;
  /** 舊分頁的左右兩頁：一頁印在翻起來的紙上，一頁留在原地等紙蓋過去。 */
  before: Record<PageSide, PageSnapshot>;
}

/**
 * 複製筆記本其中一頁目前的畫面。另一頁只留空殼，樣式的 :first-child／:nth-child(2) 才對得上。
 * 下拉選單的選項和捲動位置不會跟著 cloneNode 複製，要另外補上。
 */
export function snapshotPage(sheet: HTMLElement, side: PageSide): PageSnapshot {
  const node = sheet.cloneNode(true) as HTMLElement;
  const originals = [sheet, ...sheet.querySelectorAll<HTMLElement>('*')];
  const copies = [node, ...node.querySelectorAll<HTMLElement>('*')];
  const scrolled: [copy: HTMLElement, top: number, left: number][] = [];

  originals.forEach((original, index) => {
    const copy = copies[index]!;
    if (original instanceof HTMLSelectElement) {
      (copy as HTMLSelectElement).selectedIndex = original.selectedIndex;
    }
    if (original.scrollTop || original.scrollLeft) {
      scrolled.push([copy, original.scrollTop, original.scrollLeft]);
    }
    // 圖片已經載入過，直接畫出來，紙才不會先空白一下
    if (copy instanceof HTMLImageElement) copy.decoding = 'sync';
    // 畫面上不能有重複的 id；role 也拿掉，複製品不是真的分頁
    copy.removeAttribute('id');
    copy.removeAttribute('role');
  });

  const otherIndex = side === 'left' ? 1 : 0;
  node.querySelectorAll('.sheet__page')[otherIndex]?.replaceChildren();
  node.inert = true;

  return {
    node,
    restoreScroll: () => {
      for (const [copy, top, left] of scrolled) copy.scrollTo({ top, left, behavior: 'instant' });
    },
  };
}

/**
 * 筆記本翻頁特效：換分頁的瞬間先拍下舊分頁的樣子，真正的表單馬上換成新分頁，
 * 再由 PageLeaf 蓋上印著舊頁、新頁內容的紙翻過去。可以操作的表單永遠只有一份。
 * 往後面的分頁往左翻，往前面的分頁往右翻；翻到一半又換分頁時，直接從目前的分頁重新翻。
 * 使用者開了「減少動畫」（系統或網站設定）時直接換頁，不翻。
 *
 * 所有換分頁都要走 turnTo，它才知道目前在哪一頁、該往哪邊翻。
 */
export function usePageFlip<T extends string>(
  order: readonly T[],
  initial: T,
  setTab: (next: T) => void,
  sheetRef: RefObject<HTMLElement | null>,
) {
  const [flip, setFlip] = useState<PageFlip | null>(null);
  const currentRef = useRef(initial);
  const flipIdRef = useRef(0);

  const turnTo = useCallback(
    (next: T) => {
      const from = currentRef.current;
      if (next === from) return;
      currentRef.current = next;
      setTab(next);

      const sheet = sheetRef.current;
      if (!sheet || isMotionReduced()) {
        setFlip(null);
        return;
      }
      const distance = order.indexOf(next) - order.indexOf(from);
      flipIdRef.current += 1;
      setFlip({
        id: flipIdRef.current,
        direction: distance > 0 ? 'forward' : 'backward',
        leaves: Math.min(Math.abs(distance), MAX_LEAVES),
        // setTab 還沒重新渲染，這時畫面上仍是舊分頁
        before: { left: snapshotPage(sheet, 'left'), right: snapshotPage(sheet, 'right') },
      });
    },
    [order, setTab, sheetRef],
  );

  const endFlip = useCallback(() => setFlip(null), []);

  return { flip, turnTo, endFlip };
}

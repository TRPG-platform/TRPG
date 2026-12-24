import { useLayoutEffect, useRef } from 'react';
import type { CSSProperties, RefObject } from 'react';
import PageFace from './PageFace';
import { createAnimationGroup, RING_CENTERS, turnPaper } from './paperTurn';
import { snapshotPage } from './usePageFlip';
import type { PageFlip, PageSide, PageSnapshot } from './usePageFlip';

/** 翻一張紙的時間；連翻好幾張時每張快一點，並且一張接一張錯開（毫秒）。 */
const SINGLE_MS = 900;
const MULTI_MS = 650;
const STAGGER_MS = 140;
const EASING = 'cubic-bezier(0.45, 0.05, 0.3, 1)';

interface PageLeafProps {
  flip: PageFlip;
  image: string;
  /** 真正的頁面，這時已經換成新分頁。 */
  sheetRef: RefObject<HTMLElement | null>;
  onDone: () => void;
}

/**
 * 翻頁時蓋在筆記本上的紙（usePageFlip）。底下真正的頁面已經是新分頁，由下往上疊：
 * 1. 舊頁：留在紙要落下的那一側，等紙蓋過去。
 * 2. 影子：先掃過掀起的那一側，再掃過落下的那一側。
 * 3. 紙：沿書脊轉 180 度，正面是舊頁、背面是新頁；連翻時中間夾的是空白紙。
 * 4. 金屬環：永遠在紙的上面。
 */
export default function PageLeaf({ flip, image, sheetRef, onDone }: PageLeafProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const isForward = flip.direction === 'forward';
  const liftSide: PageSide = isForward ? 'right' : 'left';
  const landSide: PageSide = isForward ? 'left' : 'right';

  useLayoutEffect(() => {
    const root = rootRef.current;
    const sheet = sheetRef.current;
    if (!root || !sheet) return;

    const leaves = [...root.querySelectorAll<HTMLElement>('.page-leaf')];
    const placed: PageSnapshot[] = [];
    const place = (face: Element | null | undefined, snapshot: PageSnapshot) => {
      face?.querySelector('.page-face__notebook')?.append(snapshot.node);
      snapshot.restoreScroll();
      placed.push(snapshot);
    };
    place(root.querySelector('.page-flip__waiting'), flip.before[landSide]);
    place(leaves[0]?.querySelector('.page-leaf__front'), flip.before[liftSide]);
    place(leaves.at(-1)?.querySelector('.page-leaf__back'), snapshotPage(sheet, landSide));

    const duration = leaves.length > 1 ? MULTI_MS : SINGLE_MS;
    const total = duration + (leaves.length - 1) * STAGGER_MS;
    const { animate, whenDone, cancel } = createAnimationGroup();

    leaves.forEach((leaf, index) => {
      turnPaper(animate, leaf, {
        direction: flip.direction,
        // 掀起時先翻的在上面，過了書脊換後翻的在上面
        before: leaves.length - index,
        after: leaves.length + index + 1,
        options: { duration, delay: index * STAGGER_MS, easing: EASING },
      });
    });

    const castOptions = { duration: total, easing: 'ease-in-out' };
    animate(
      root.querySelector('.page-flip__cast--lift'),
      [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0, offset: 0.55 }, { opacity: 0 }],
      castOptions,
    );
    animate(
      root.querySelector('.page-flip__cast--land'),
      [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }],
      castOptions,
    );

    whenDone(onDone);
    return () => {
      cancel();
      placed.forEach((snapshot) => snapshot.node.remove());
    };
  }, [flip, landSide, liftSide, onDone, sheetRef]);

  return (
    <div
      ref={rootRef}
      className="page-flip"
      style={{ '--notebook-image': `url(${image})` } as CSSProperties}
      aria-hidden="true"
    >
      <PageFace side={landSide} className="page-flip__waiting" />
      <div className={`page-flip__cast page-flip__cast--lift page-face--${liftSide}`} />
      <div className={`page-flip__cast page-flip__cast--land page-face--${landSide}`} />
      {Array.from({ length: flip.leaves }, (_, index) => (
        <div key={index} className="page-leaf">
          <PageFace side={liftSide} className="page-leaf__front" />
          <PageFace side={landSide} className="page-leaf__back" />
        </div>
      ))}
      {RING_CENTERS.map((center) => (
        <div
          key={center}
          className="page-flip__ring"
          style={{ '--ring-center': `${center}px` } as CSSProperties}
        />
      ))}
    </div>
  );
}

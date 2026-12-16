import { useLayoutEffect, useRef } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { snapshotPage } from './usePageFlip';
import type { PageFlip, PageSide, PageSnapshot } from './usePageFlip';

/** 翻一張紙的時間；連翻好幾張時每張快一點，並且一張接一張錯開（毫秒）。 */
const SINGLE_MS = 900;
const MULTI_MS = 650;
const STAGGER_MS = 140;
const EASING = 'cubic-bezier(0.45, 0.05, 0.3, 1)';

/** 底圖上五個金屬環的中心高度（px）。 */
const RING_CENTERS = [158, 322, 510, 690, 861];

interface PageLeafProps {
  flip: PageFlip;
  image: string;
  /** 真正的頁面，這時已經換成新分頁。 */
  sheetRef: RefObject<HTMLElement | null>;
  onDone: () => void;
}

/** 一面紙：底圖的左頁或右頁，內容（頁面快照）由 PageLeaf 放進 .page-face__notebook。 */
function PageFace({ side, className = '' }: { side: PageSide; className?: string }) {
  return (
    <div className={`page-face page-face--${side} ${className}`}>
      <div className="page-face__notebook" />
      <div className="page-face__shade" />
    </div>
  );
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
    const animations: Animation[] = [];
    const animate = (
      element: Element | null,
      keyframes: Keyframe[],
      options: KeyframeAnimationOptions,
    ) => {
      if (element) animations.push(element.animate(keyframes, { fill: 'both', ...options }));
    };

    leaves.forEach((leaf, index) => {
      // easing 套在整段動畫上，所以 offset 0.5 一定是紙側立（90 度）的那一刻
      const options = { duration, delay: index * STAGGER_MS, easing: EASING };
      // 掀起時先翻的在上面，過了書脊換後翻的在上面
      const before = leaves.length - index;
      const after = leaves.length + index + 1;
      animate(
        leaf,
        [
          { transform: 'rotateY(0deg)', zIndex: before },
          { zIndex: before, offset: 0.5 },
          { zIndex: after, offset: 0.5 },
          { transform: `rotateY(${isForward ? -180 : 180}deg)`, zIndex: after },
        ],
        options,
      );
      // 側立時換面：backface-visibility 之外再保險一次，避免 Safari 露出背面
      const front = leaf.querySelector('.page-leaf__front');
      const back = leaf.querySelector('.page-leaf__back');
      const shown = { visibility: 'visible' };
      const hidden = { visibility: 'hidden' };
      const half = { offset: 0.5 };
      animate(front, [shown, { ...shown, ...half }, { ...hidden, ...half }, hidden], options);
      animate(back, [hidden, { ...hidden, ...half }, { ...shown, ...half }, shown], options);
      // 紙面越立起來越暗，落下時變回原本的亮度
      const shade = (face: Element | null) => face?.querySelector('.page-face__shade') ?? null;
      animate(shade(front), [{ opacity: 0 }, { opacity: 1, ...half }, { opacity: 1 }], options);
      animate(shade(back), [{ opacity: 1 }, { opacity: 1, ...half }, { opacity: 0 }], options);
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

    Promise.all(animations.map((animation) => animation.finished)).then(onDone, () => {
      // 翻到一半被取消（又換了分頁或離開頁面），由下面的清理處理
    });
    return () => {
      animations.forEach((animation) => animation.cancel());
      placed.forEach((snapshot) => snapshot.node.remove());
    };
  }, [flip, isForward, landSide, liftSide, onDone, sheetRef]);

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

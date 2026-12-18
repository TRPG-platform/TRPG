import { useLayoutEffect, useRef } from 'react';
import type { CSSProperties, RefObject } from 'react';
import PageFace from './PageFace';
import { createAnimationGroup, RING_CENTERS, turnPaper } from './paperTurn';

/** 時間軸（毫秒）：闔著停一下 → 翻開封面 → 封面側立時開始連翻空白紙 → 淡出，露出真正的頁面。 */
const HOLD_MS = 400;
const COVER_MS = 850;
const LEAF_COUNT = 4;
const LEAF_MS = 550;
const LEAF_STAGGER_MS = 90;
const LEAVES_START_MS = HOLD_MS + COVER_MS / 2;
const LANDED_MS = LEAVES_START_MS + (LEAF_COUNT - 1) * LEAF_STAGGER_MS + LEAF_MS;
const FADE_MS = 150;
const TABS_MS = 200;
const EASING = 'cubic-bezier(0.45, 0.05, 0.3, 1)';

/** 闔上時整本書縮小並往左移，放在筆記本範圍的正中間（舞台座標）。 */
const CLOSED_SCALE = 0.92;
const CLOSED_SHIFT_X = -351;

/** 單獨按下這些鍵不算要跳過。 */
const MODIFIER_KEYS = ['Control', 'Shift', 'Alt', 'Meta'];

interface BookOpeningProps {
  /** 闔上的手冊。 */
  cover: string;
  /** 攤開的筆記本底圖。 */
  image: string;
  stageRef: RefObject<HTMLElement | null>;
  onDone: () => void;
}

/**
 * 進入「我的角色」時，闔上的調查員手冊翻開成筆記本（#237）。真正的筆記本一直在底下，由下往上疊：
 * 1. 書背、紙張厚度、封底：墊在筆記本後面，翻開時淡出。
 * 2. 真正的筆記本：紙都落下之前只露出右半邊。
 * 3. 空白紙：封面側立後一張接一張翻過去。
 * 4. 封面：正面是手冊封面，背面是筆記本的左半邊，落下後換到空白紙下面。
 *
 * 點一下或按任意鍵就跳過。
 */
export default function BookOpening({ cover, image, stageRef, onDone }: BookOpeningProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const root = rootRef.current;
    const coverLeaf = root?.querySelector('.book-cover');
    if (!stage || !root || !coverLeaf) return;

    const { animate, whenDone, cancel } = createAnimationGroup();
    const coverOptions = { duration: COVER_MS, delay: HOLD_MS, easing: EASING };

    // translate 在縮放（transform）之外，所以要自己乘上舞台的縮放比例
    animate(
      stage,
      [
        {
          translate: `calc(${CLOSED_SHIFT_X}px * var(--stage-scale)) 0px`,
          scale: String(CLOSED_SCALE),
        },
        { translate: '0px 0px', scale: '1' },
      ],
      coverOptions,
    );
    turnPaper(animate, coverLeaf, {
      direction: 'forward',
      before: 20,
      after: 0,
      options: coverOptions,
    });
    animate(baseRef.current, [{ opacity: 1 }, { opacity: 0, offset: 0.6 }, { opacity: 0 }], {
      ...coverOptions,
    });
    animate(
      root.querySelector('.page-flip__cast'),
      [{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }],
      coverOptions,
    );
    // 金屬環的左半邊等封面翻過書脊才出現，闔著時不能露在書背上
    const rightHalf = { clipPath: 'inset(0 0 0 53px)' };
    const whole = { clipPath: 'inset(0 0 0 0px)' };
    root.querySelectorAll('.page-flip__ring').forEach((ring) => {
      animate(
        ring,
        [rightHalf, { ...rightHalf, offset: 0.5 }, { ...whole, offset: 0.5 }, whole],
        coverOptions,
      );
    });

    root.querySelectorAll('.book-opening__paper').forEach((leaf, index) => {
      turnPaper(animate, leaf, {
        direction: 'forward',
        before: LEAF_COUNT - index,
        after: LEAF_COUNT + index + 1,
        options: {
          duration: LEAF_MS,
          delay: LEAVES_START_MS + index * LEAF_STAGGER_MS,
          easing: EASING,
        },
      });
    });

    // 紙都落下後才露出真正的左頁，再讓上面的空白紙淡出
    const halfNotebook = { clipPath: 'inset(0 0 0 956px)' };
    animate(stage.querySelector('.notebook'), [halfNotebook, halfNotebook], {
      duration: LANDED_MS,
      fill: 'none',
    });
    animate(root, [{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, delay: LANDED_MS });
    // 分頁標籤從筆記本後面滑出來
    animate(
      stage.querySelector('.notebook__tabs'),
      [
        { opacity: 0, translate: '-70px 0px' },
        { opacity: 1, translate: '-50px 0px', offset: 0.2 },
        { opacity: 1, translate: '0px 0px' },
      ],
      { duration: TABS_MS, delay: LANDED_MS, easing: 'ease-out' },
    );
    whenDone(onDone);

    // 進頁面之前就按住的鍵（例如 Ctrl+R 的 Ctrl）會一直送出 keydown，不算要跳過
    const skipByKey = (event: KeyboardEvent) => {
      if (!event.repeat && !MODIFIER_KEYS.includes(event.key)) onDone();
    };
    window.addEventListener('pointerdown', onDone);
    window.addEventListener('keydown', skipByKey);
    return () => {
      cancel();
      window.removeEventListener('pointerdown', onDone);
      window.removeEventListener('keydown', skipByKey);
    };
  }, [onDone, stageRef]);

  const images = {
    '--notebook-image': `url(${image})`,
    '--handbook-image': `url(${cover})`,
  } as CSSProperties;

  const pages = (
    <>
      <img className="handbook__body" src={cover} alt="" decoding="sync" />
      <div className="handbook__strap-patch" />
    </>
  );

  return (
    <>
      <div ref={baseRef} className="handbook handbook--base" style={images} aria-hidden="true">
        <div className="handbook__inner-pages">{pages}</div>
        {pages}
      </div>
      <div ref={rootRef} className="page-flip book-opening" style={images} aria-hidden="true">
        {Array.from({ length: LEAF_COUNT }, (_, index) => (
          <div key={index} className="page-leaf book-opening__paper">
            <PageFace side="right" className="page-leaf__front" />
            <PageFace side="left" className="page-leaf__back" />
          </div>
        ))}
        <div className="page-flip__cast page-face--right" />
        {RING_CENTERS.map((center) => (
          <div
            key={center}
            className="page-flip__ring"
            style={{ '--ring-center': `${center}px` } as CSSProperties}
          />
        ))}
        <div className="page-leaf book-cover">
          <div className="page-leaf__front book-cover__front">
            <div className="handbook">
              <img src={cover} alt="" decoding="sync" />
              <div className="page-face__shade" />
            </div>
          </div>
          <div className="page-leaf__back book-cover__back">
            <div className="page-face__shade" />
          </div>
        </div>
      </div>
    </>
  );
}

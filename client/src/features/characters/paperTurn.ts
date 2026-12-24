/** 底圖上五個金屬環的中心高度（px）。 */
export const RING_CENTERS = [158, 322, 510, 690, 861];

export type Animate = (
  element: Element | null,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
) => void;

/** 一組同時播放的動畫：全部播完才呼叫 onDone；cancel 之後不會再呼叫。 */
export function createAnimationGroup() {
  const animations: Animation[] = [];
  const animate: Animate = (element, keyframes, options) => {
    if (element) animations.push(element.animate(keyframes, { fill: 'both', ...options }));
  };
  return {
    animate,
    whenDone: (onDone: () => void) => {
      Promise.all(animations.map((animation) => animation.finished)).then(onDone, () => {
        // 播到一半被取消，由呼叫的元件自己清理
      });
    },
    cancel: () => animations.forEach((animation) => animation.cancel()),
  };
}

interface PaperTurn {
  direction: 'forward' | 'backward';
  /** 側立之前、之後的疊放順序。 */
  before: number;
  after: number;
  options: KeyframeAnimationOptions;
}

/**
 * 一張紙（.page-leaf）沿書脊轉 180 度。
 * easing 套在整段動畫上，所以 offset 0.5 一定是紙側立（90 度）的那一刻。
 */
export function turnPaper(
  animate: Animate,
  leaf: Element,
  { direction, before, after, options }: PaperTurn,
) {
  animate(
    leaf,
    [
      { transform: 'rotateY(0deg)', zIndex: before },
      { zIndex: before, offset: 0.5 },
      { zIndex: after, offset: 0.5 },
      { transform: `rotateY(${direction === 'forward' ? -180 : 180}deg)`, zIndex: after },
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
}

import type { CSSProperties } from 'react';
import type { FlipDirection } from './usePageFlip';

/** 紙切成幾條：越多彎得越圓順，但元素也越多。 */
const STRIPS = 12;
/** 紙頁大小與位置，和 CharactersPage.css 的 .sheet__page 相同。 */
const PAGE_WIDTH = 744;
const RIGHT_PAGE_LEFT = 1012;
const LEFT_PAGE_RIGHT = 901;
const STRIP_WIDTH = PAGE_WIDTH / STRIPS;

interface PageLeafProps {
  direction: FlipDirection;
  image: string;
  onDone: () => void;
}

/**
 * 翻頁時翻過去的那張空白紙（usePageFlip）。
 * 紙切成直條、一條套一條，每條相對前一條再彎一點（CSS 的 page-leaf-bend），
 * 彎曲會一路累加，整張紙看起來就是軟的、會彎。
 * 正面取筆記本底圖的右頁、背面取左頁，翻過去之後左右才會對得上。
 */
export default function PageLeaf({ direction, image, onDone }: PageLeafProps) {
  const strip = (index: number) => {
    const style = {
      '--leaf-front-x': `${-(RIGHT_PAGE_LEFT + index * STRIP_WIDTH)}px`,
      '--leaf-back-x': `${-(LEFT_PAGE_RIGHT - (index + 1) * STRIP_WIDTH)}px`,
    } as CSSProperties;

    return (
      <div className="page-leaf__strip" style={style}>
        <div className="page-leaf__face page-leaf__face--front" />
        <div className="page-leaf__face page-leaf__face--back" />
        {index + 1 < STRIPS && strip(index + 1)}
      </div>
    );
  };

  return (
    <div
      className={`page-leaf page-leaf--${direction}`}
      style={
        { '--leaf-image': `url(${image})`, '--leaf-strip': `${STRIP_WIDTH}px` } as CSSProperties
      }
      aria-hidden="true"
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) onDone();
      }}
    >
      {strip(0)}
    </div>
  );
}

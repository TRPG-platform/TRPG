import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './NameTooltip.css';

// 玩家名字太長被截成「…」時，滑鼠移上去或用鍵盤 Tab 到名字上，在這一列右邊顯示名牌和完整名字。
// 只有真的被截斷才會出現；提示框放在 body 底下，才不會被可捲動的玩家列表切掉。
// 依 WCAG 1.4.13：滑鼠可以移到提示框上、按 Esc 可以關掉。
// 完整名字本來就在畫面文字裡（截斷只是視覺效果），所以提示框對螢幕閱讀器隱藏，避免念兩次。

const TOOLTIP_GAP = 8;
// 角色名字上限 20 字：20 個中文字（13px 粗體約 260px）加內距和邊框，290px 放得下一行
const TOOLTIP_MAX_WIDTH = 290;
const VIEWPORT_MARGIN = 8;
const HIDE_DELAY_MS = 120;

interface NameTooltipProps {
  /** 提示框裡的完整名字。 */
  fullName: string;
  /** 名牌上的身分標籤，跟玩家列表一樣。 */
  isGm: boolean;
  className: string;
  /** 名字有可能被截斷時才設 true：名字才能用鍵盤 Tab 到。 */
  isFocusable: boolean;
  children: ReactNode;
}

interface TooltipPosition {
  left: number;
  /** 這一列的垂直中心，名牌以這條線置中。 */
  top: number;
}

/**
 * 名字有沒有被截成「…」。複製一份看不見、不限行數的名字放在同一個位置，比它跟畫面上的名字高度；
 * Safari 的 -webkit-line-clamp 截斷後 scrollHeight 不會變大，不能只比 scrollHeight。
 */
function isTruncated(element: HTMLElement): boolean {
  const parent = element.parentElement;
  if (!parent) return false;
  const clone = element.cloneNode(true) as HTMLElement;
  clone.removeAttribute('tabindex');
  Object.assign(clone.style, {
    position: 'absolute',
    visibility: 'hidden',
    width: `${element.clientWidth}px`,
    maxWidth: 'none',
    display: 'block',
    webkitLineClamp: 'unset',
    whiteSpace: getComputedStyle(element).whiteSpace === 'nowrap' ? 'nowrap' : 'normal',
  });
  parent.appendChild(clone);
  const isOverflowing =
    clone.scrollHeight > element.clientHeight + 1 || clone.scrollWidth > element.clientWidth + 1;
  clone.remove();
  return isOverflowing;
}

export default function NameTooltip({
  fullName,
  isGm,
  className,
  isFocusable,
  children,
}: NameTooltipProps) {
  const nameRef = useRef<HTMLSpanElement>(null);
  const hideTimerRef = useRef<number | undefined>(undefined);
  const [position, setPosition] = useState<TooltipPosition | null>(null);

  function cancelHide() {
    window.clearTimeout(hideTimerRef.current);
  }

  function show() {
    cancelHide();
    const element = nameRef.current;
    if (!element || !isTruncated(element)) return;
    // 名牌放在這一列的右邊，跟整列垂直置中；右邊空間不夠時貼著視窗右緣
    const row = element.closest('.player-row') ?? element;
    const rowRect = row.getBoundingClientRect();
    setPosition({
      left: Math.min(
        rowRect.right + TOOLTIP_GAP,
        window.innerWidth - TOOLTIP_MAX_WIDTH - VIEWPORT_MARGIN,
      ),
      top: rowRect.top + rowRect.height / 2,
    });
  }

  function hideLater() {
    cancelHide();
    hideTimerRef.current = window.setTimeout(() => setPosition(null), HIDE_DELAY_MS);
  }

  useEffect(() => {
    if (!position) return;
    const hide = () => setPosition(null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide();
    };
    window.addEventListener('keydown', onKeyDown);
    // 列表捲動或視窗大小改變時，位置會跑掉，直接關掉
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [position]);

  useEffect(() => cancelHide, []);

  return (
    <>
      <span
        ref={nameRef}
        className={className}
        tabIndex={isFocusable ? 0 : undefined}
        onMouseEnter={show}
        onMouseLeave={hideLater}
        onFocus={show}
        onBlur={() => setPosition(null)}
      >
        {children}
      </span>
      {position &&
        createPortal(
          <span
            className={`name-tooltip name-tooltip--${isGm ? 'gm' : 'pl'}`}
            style={{ left: position.left, top: position.top, maxWidth: TOOLTIP_MAX_WIDTH }}
            aria-hidden="true"
            onMouseEnter={cancelHide}
            onMouseLeave={hideLater}
          >
            <span className={`player-row__badge player-row__badge--${isGm ? 'gm' : 'pl'}`}>
              {isGm ? 'GM' : 'PL'}
            </span>
            <span className="name-tooltip__name">{fullName}</span>
          </span>,
          document.body,
        )}
    </>
  );
}

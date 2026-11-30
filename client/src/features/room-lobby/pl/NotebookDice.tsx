import { ALL_SKILLS, type DerivedSheet } from '@takoyaki/shared';
import { useEffect, useId, useMemo, useRef, type CSSProperties } from 'react';
import DiceTool from '../../dice/DiceTool';
import { DICE_GAP, DICE_IMAGE, DICE_WIDTH, NOTEBOOK } from './notebookDiceLayout';
import './NotebookDice.css';

// 建立新角色筆記本右側的擲骰工具，和筆記本排在同一排、下緣對齊。
// 直接使用遊戲房共用的 DiceTool（和遊戲大廳同一套擲骰視窗、動畫與紀錄），
// 並打開「擲骰紀錄」分頁；「技能判定」會帶入正在填寫的角色技能值。
// 滑鼠移到骰子上（或用鍵盤選到）時，在骰子上方顯示小提示，讓玩家知道骰子可以點。

const STAGE_WIDTH = 1929;

const layoutVars = {
  '--notebook-dice-width': `${DICE_WIDTH}px`,
  '--notebook-dice-gap': `${DICE_GAP}px`,
  '--dice-ratio': DICE_IMAGE.height / DICE_IMAGE.width,
  '--dice-pad-left': DICE_IMAGE.left / DICE_IMAGE.width,
  '--dice-pad-right': DICE_IMAGE.right / DICE_IMAGE.width,
  '--dice-pad-top': DICE_IMAGE.top / DICE_IMAGE.height,
  '--dice-pad-bottom': DICE_IMAGE.bottom / DICE_IMAGE.height,
  '--notebook-right': NOTEBOOK.right,
  '--notebook-bottom-gap': 1054 - NOTEBOOK.bottom,
} as CSSProperties;

export default function NotebookDice({ derived }: { derived: DerivedSheet | null }) {
  const ref = useRef<HTMLElement>(null);
  const tooltipId = useId();
  const skills = useMemo(
    () =>
      derived
        ? ALL_SKILLS.map((skill) => [skill.name, derived.skills[skill.id]?.final ?? 0] as const)
        : [],
    [derived],
  );

  // DiceTool 是共用元件；從外面把提示文字接到骰子按鈕上，螢幕閱讀器也會念出來。
  useEffect(() => {
    ref.current?.querySelector('.dice-launcher')?.setAttribute('aria-describedby', tooltipId);
  }, [tooltipId]);

  // 筆記本大小、位置一變就更新兩件事：
  // 1. 骰子放在「筆記本皮面」和「彈窗右邊框」正中間（至少離皮面 DICE_GAP），寫成 --dice-shift。
  //    筆記本被高度限制而變窄時，右邊會多出空位，骰子就跟著往右移到中間。
  // 2. 擲骰動畫（.dice-demo）預設在整個畫面正中央；筆記本開著時改到筆記本正中央
  //    （水平對齊中間的金屬環），寫在 <body> 上給 NotebookDice.css 用；關閉筆記本時清掉。
  useEffect(() => {
    const aside = ref.current;
    const frame = aside?.closest('.characters__frame');
    const win = aside?.closest('.create-notebook__window');
    if (!aside || !frame || !win) return;
    const { style } = document.body;
    const visibleDiceWidth =
      (DICE_WIDTH * (DICE_IMAGE.width - DICE_IMAGE.left - DICE_IMAGE.right)) / DICE_IMAGE.width;
    const update = () => {
      const rect = frame.getBoundingClientRect();
      const scale = rect.width / STAGE_WIDTH;
      const leather = rect.left + NOTEBOOK.right * scale;
      const border =
        win.getBoundingClientRect().right - parseFloat(getComputedStyle(win).borderRightWidth);
      const shift = Math.max(0, (border - leather - visibleDiceWidth) / 2 - DICE_GAP);
      aside.style.setProperty('--dice-shift', `${shift}px`);
      style.setProperty('--notebook-roll-x', `${rect.left + NOTEBOOK.spineX * scale}px`);
      style.setProperty('--notebook-roll-y', `${rect.top + NOTEBOOK.centerY * scale}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      style.removeProperty('--notebook-roll-x');
      style.removeProperty('--notebook-roll-y');
    };
  }, []);

  return (
    <aside className="notebook-dice" aria-label="擲骰" ref={ref} style={layoutVars}>
      <DiceTool skills={skills} showHistoryTab />
      <span className="notebook-dice__tooltip" role="tooltip" id={tooltipId}>
        點擊開啟擲骰工具
      </span>
    </aside>
  );
}

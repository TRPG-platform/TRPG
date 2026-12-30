import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import AttackGame from './AttackGame';
import { WEAPON_IMAGES } from './weaponImages';
import './SiteAttack.css';

/**
 * 測試網站首頁右下角的「攻擊網站」按鈕（只在測試網站分支 codex/team-integration-1214，不進 dev）。
 * 按下去可以拿武器亂砸畫面；全部是蓋在網頁上的特效，離開就恢復，不會動到網站和資料。
 */
export default function SiteAttackButton() {
  const [isPlaying, setIsPlaying] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const hasPlayed = useRef(false);

  const leave = useCallback(() => setIsPlaying(false), []);

  // 離開後把焦點還給按鈕，用鍵盤的人才不會迷路
  useEffect(() => {
    if (isPlaying) hasPlayed.current = true;
    else if (hasPlayed.current) buttonRef.current?.focus({ preventScroll: true });
  }, [isPlaying]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="site-attack-button"
        onClick={() => setIsPlaying(true)}
      >
        <img src={WEAPON_IMAGES.hammer} alt="" width="22" height="22" />
        攻擊網站
      </button>
      {isPlaying && createPortal(<AttackGame onLeave={leave} />, document.body)}
    </>
  );
}

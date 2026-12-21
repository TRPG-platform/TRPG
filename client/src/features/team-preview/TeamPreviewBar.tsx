import { useEffect } from 'react';
import { useSignedIn } from '../../auth/session';
import { isTeamPreview, leaveTeamPreview, openTeamPreview } from './previewMode';
import { PREVIEW_GAME_PATHS, PREVIEW_TABS, activePreviewPath } from './previewTabs';
import './TeamPreviewBar.css';

// 測試網站底部的預覽頁籤（只在測試網站分支 codex/team-integration-1214，不進 dev）。
// 點頁籤會進入預覽模式：整頁重新載入、改用假資料和假後端，不會開房、不會留下紀錄。

export default function TeamPreviewBar({ pathname, search }: { pathname: string; search: string }) {
  const isSignedIn = useSignedIn();
  const isVisible = isTeamPreview || isSignedIn;
  // 頁籤固定在畫面最下面；頁面底部留出一樣高的空間，才不會被擋住
  useEffect(() => {
    document.documentElement.classList.toggle('has-team-preview-bar', isVisible);
  }, [isVisible]);
  // 預覽的房間大廳按「開始遊戲」會去舊的簡化遊戲房；改成去假遊戲房，和真的房間一樣
  useEffect(() => {
    const view = /^\/preview\/game-room\/(gm|pl)/.exec(pathname)?.[1];
    if (isTeamPreview && view) window.location.replace(PREVIEW_GAME_PATHS[view as 'gm' | 'pl']);
  }, [pathname]);
  if (!isVisible) return null;

  const active = isTeamPreview ? activePreviewPath(pathname, search) : null;
  const link = (label: string, path: string, className = 'team-preview__tab') => (
    <button
      key={path}
      type="button"
      className={className}
      aria-current={active === path ? 'page' : undefined}
      onClick={() => openTeamPreview(path)}
    >
      {label}
    </button>
  );

  return (
    <nav className="team-preview" aria-label="測試站頁面預覽">
      <span className="team-preview__label" title="點頁籤切換頁面；預覽用假資料，不會開房、不會留下紀錄">
        {isTeamPreview ? '預覽中・不存檔' : '預覽'}
      </span>
      <div className="team-preview__tabs">
        {PREVIEW_TABS.map((tab) =>
          tab.path ? (
            link(tab.label, tab.path)
          ) : (
            <span key={tab.label} className="team-preview__group">
              <span className="team-preview__group-name">{tab.label}</span>
              {link('GM', tab.views!.gm, 'team-preview__view')}
              {link('PL', tab.views!.pl, 'team-preview__view')}
            </span>
          ),
        )}
      </div>
      {isTeamPreview && (
        <button type="button" className="team-preview__leave" onClick={leaveTeamPreview}>
          離開預覽
        </button>
      )}
    </nav>
  );
}

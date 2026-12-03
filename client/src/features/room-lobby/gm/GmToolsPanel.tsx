import { Link } from 'react-router';
import LobbyIcon, { type LobbyIconName } from '../components/LobbyIcon';
import './GmToolsPanel.css';

// GM 工具（room-lobby「Start the game」）。
// 三個工具先連到目前已有的頁面：
// - 預覽房間 → PL 視角的遊戲房預覽
// - 編輯劇本 → 劇本編輯頁（目前只有新增頁，還沒有編輯既有劇本）
// - 場景與素材管理 → 劇本與素材管理
// TODO：遊戲房、劇本編輯接上房間與劇本 ID 後，改成帶入這個房間的資料。

const TOOLS: { label: string; icon: LobbyIconName; to: string }[] = [
  { label: '預覽房間', icon: 'monitor', to: '/preview/game-room/pl?mode=preview' },
  { label: '編輯劇本', icon: 'edit', to: '/scripts/new' },
  { label: '場景與素材管理', icon: 'folder', to: '/scripts' },
];

interface GmToolsPanelProps {
  canStart: boolean;
  isStarted: boolean;
  onStart: () => void;
}

export default function GmToolsPanel({ canStart, isStarted, onStart }: GmToolsPanelProps) {
  let startLabel = '開始跑團';
  if (isStarted) startLabel = '跑團已開始';
  else if (!canStart) startLabel = '等待所有玩家準備';

  return (
    <section className="gm-tools" aria-labelledby="gm-tools-title">
      <h2 id="gm-tools-title" className="gm-tools__title">
        <LobbyIcon name="bolt" size={16} />
        GM 工具
      </h2>

      <div className="gm-tools__actions">
        {TOOLS.map(({ label, icon, to }) => (
          <Link key={label} className="gm-tools__button" to={to}>
            <LobbyIcon name={icon} size={18} />
            {label}
          </Link>
        ))}
      </div>

      <button
        type="button"
        className="gm-tools__start"
        disabled={!canStart || isStarted}
        onClick={onStart}
      >
        {canStart && !isStarted && <LobbyIcon name="play" size={18} />}
        {startLabel}
      </button>
    </section>
  );
}

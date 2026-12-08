import { useId } from 'react';
import type { RoomLobbyState } from '../../../data/roomLobby';
import LobbyIcon from './LobbyIcon';
import { formatDuration, formatSchedule } from '../lobbyFormat';
import './ScriptInfoPanel.css';

// 房間大廳左欄的劇本資訊（room-lobby「Lobby overview」），GM 和 PL 共用。
// 試做：房間剛建立時還沒有劇本（script 為 null），GM 在這裡選；選好後封面底部有「預覽」「更換」，點封面或標題也能預覽。

interface ScriptInfoPanelProps {
  script: RoomLobbyState['script'];
  ruleName: string;
  playStyle: string;
  /** 房間目前使用的規則（GM 可以在跑團設定修改）。 */
  ruleSystem: string;
  gmName: string;
  playerCount: number;
  maxPlayers: number;
  scheduledAt: string | null;
  /** 打開劇本預覽。 */
  onPreview: () => void;
  /** 只有 GM 傳：打開選劇本視窗。PL 不傳，就只能看。 */
  onChooseScript?: () => void;
  /** 有玩家已準備：不能更換劇本，「更換劇本」停用並說明原因。 */
  isScriptLocked?: boolean;
}

export default function ScriptInfoPanel({
  script,
  ruleName,
  playStyle,
  ruleSystem,
  gmName,
  playerCount,
  maxPlayers,
  scheduledAt,
  onPreview,
  onChooseScript,
  isScriptLocked = false,
}: ScriptInfoPanelProps) {
  // 換劇本限制的說明只寫在封面下方那一行（不另外用滑過提示，避免兩句重疊）
  const lockNoteId = useId();
  const roomMeta = (
    <dl className="script-info__meta">
      <div>
        <dt>GM</dt>
        <dd>{gmName}</dd>
      </div>
      <div>
        <dt>規則</dt>
        <dd>{ruleSystem}</dd>
      </div>
      <div>
        <dt>玩家</dt>
        <dd>
          {playerCount} / {maxPlayers}
        </dd>
      </div>
      {script && formatDuration(script.estimatedHoursMin, script.estimatedHoursMax) && (
        <div>
          <dt>時長</dt>
          <dd>{formatDuration(script.estimatedHoursMin, script.estimatedHoursMax)}</dd>
        </div>
      )}
      {scheduledAt && (
        <div className="script-info__meta-wide">
          <dt>開團</dt>
          <dd>{formatSchedule(scheduledAt)}</dd>
        </div>
      )}
    </dl>
  );

  if (!script) {
    return (
      <section className="script-info" aria-labelledby="script-info-title">
        <div className="script-info__cover script-info__cover--placeholder">
          {onChooseScript ? (
            <button type="button" className="script-info__choose" onClick={onChooseScript}>
              ＋ 選擇劇本
            </button>
          ) : (
            <span>等待 GM 選擇劇本</span>
          )}
        </div>
        <h2 id="script-info-title" className="script-info__title script-info__title--empty">
          尚未選擇劇本
        </h2>
        <p className="script-info__synopsis script-info__hint">
          {onChooseScript
            ? '選好劇本後，玩家就能看到劇本資訊。開始跑團前需要先選擇劇本。'
            : 'GM 選好劇本後，這裡會顯示劇本資訊。'}
        </p>
        {roomMeta}
      </section>
    );
  }

  return (
    <section className="script-info script-info--has-script" aria-labelledby="script-info-title">
      {/* 封面：整張可點開預覽；底部漸層條上並排「預覽劇本」「更換劇本」（PL 只有預覽） */}
      <div className="script-info__cover-wrap">
        <button
          type="button"
          className="script-info__cover-button"
          aria-label={`預覽劇本「${script.title}」`}
          onClick={onPreview}
        >
          {script.coverUrl ? (
            <img className="script-info__cover" src={script.coverUrl} alt="" />
          ) : (
            <span className="script-info__cover script-info__cover--empty" />
          )}
        </button>
        <div className="script-info__cover-bar">
          <button type="button" className="script-info__pill" onClick={onPreview}>
            <LobbyIcon name="eye" size={14} />
            預覽
          </button>
          {onChooseScript && (
            <button
              type="button"
              className="script-info__pill"
              disabled={isScriptLocked}
              aria-describedby={lockNoteId}
              onClick={onChooseScript}
            >
              <LobbyIcon name={isScriptLocked ? 'lock' : 'swap'} size={14} />
              {isScriptLocked ? '已鎖定' : '更換'}
            </button>
          )}
        </div>
      </div>

      {/* 只有 GM：說明換劇本的限制。鎖定前後都是一行，切換時版面不會跳 */}
      {onChooseScript && (
        <p
          id={lockNoteId}
          className={`script-info__lock-note${isScriptLocked ? ' script-info__lock-note--locked' : ''}`}
          role="status"
        >
          <LobbyIcon name="lock" size={13} />
          {isScriptLocked ? '已有玩家準備，劇本已鎖定' : '玩家按下準備後就不能更換劇本'}
        </p>
      )}

      <h2 id="script-info-title" className="script-info__title">
        <button type="button" className="script-info__title-button" onClick={onPreview}>
          {script.title}
        </button>
      </h2>
      <p className="script-info__subtitle">
        {ruleName} ・ {playStyle}
      </p>

      <p className="script-info__synopsis">{script.synopsis}</p>

      {roomMeta}

      {script.tags.length > 0 && (
        <ul className="script-info__tags" aria-label="標籤">
          {script.tags.map((tag) => (
            <li key={tag} className="script-info__tag">
              {tag}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

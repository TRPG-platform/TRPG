import type { LobbyCharacter } from '../../../data/roomLobby';
import { formatStat } from '../lobbyFormat';
import LobbyIcon from '../components/LobbyIcon';
import './CharacterSummaryCard.css';

// 「我的角色」分頁：本次選擇的角色摘要，只能看（room-lobby「Choose a character for this game」）。
// 點整張卡片（任何地方）打開完整角色卡（唯讀）：名字是按鈕，用 ::after 撐滿整張卡。

interface CharacterSummaryCardProps {
  character: LobbyCharacter;
  /** 打開完整角色卡（唯讀彈出視窗）。 */
  onViewSheet: () => void;
}

export default function CharacterSummaryCard({
  character,
  onViewSheet,
}: CharacterSummaryCardProps) {
  return (
    <article className="character-summary" aria-labelledby="character-summary-name">
      <div className="character-summary__head">
        {character.portraitUrl ? (
          <img className="character-summary__portrait" src={character.portraitUrl} alt="" />
        ) : (
          <span className="character-summary__portrait" aria-hidden="true" />
        )}
        <div>
          <h3 id="character-summary-name" className="character-summary__name">
            <button
              type="button"
              className="character-summary__open"
              title="查看完整角色卡"
              aria-label={`查看「${character.name}」的完整角色卡`}
              onClick={onViewSheet}
            >
              {character.name}
            </button>
          </h3>
          <p className="character-summary__occupation">{character.occupation}</p>
        </div>
      </div>

      <ul className="character-summary__stats" aria-label="角色狀態">
        <li className="character-summary__stat">
          <LobbyIcon name="heart" size={14} className="character-summary__hp-icon" />
          HP {formatStat(character.hp, character.hpMax)}
        </li>
        <li className="character-summary__stat">
          <LobbyIcon name="brain" size={14} className="character-summary__san-icon" />
          SAN {formatStat(character.san, character.sanMax)}
        </li>
      </ul>

      <div className="character-summary__profile">
        <h4 className="character-summary__profile-title">簡介</h4>
        {character.summary.trim() ? (
          <p className="character-summary__summary">{character.summary}</p>
        ) : (
          <p className="character-summary__summary character-summary__summary--empty">
            這位調查員還沒有簡介。點這張卡可以查看完整角色卡，要補上簡介請到「我的角色」頁編輯。
          </p>
        )}
        <p className="character-summary__selected">已選擇該角色</p>
      </div>
    </article>
  );
}

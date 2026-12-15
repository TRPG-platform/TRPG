import type { LobbyMember } from '../../../data/roomLobby';
import NameTooltip from './NameTooltip';

// 玩家列表的一列：頭像、GM／PL 標籤、名稱（PL 大廳的玩家顯示角色名字和立繪）、在線狀態、已準備。
// 狀態不能只靠顏色區分，所以綠點旁邊附上螢幕閱讀器文字（開發注意事項第 11 節）。

/** 名字字數超過這些門檻就縮小字級、允許換行（暱稱上限 20 字）。 */
const NAME_MEDIUM_LENGTH = 7;
const NAME_LONG_LENGTH = 13;

function getNameSizeClass(displayName: string): string {
  // 用 Array.from 算字數，表情符號之類的字才不會被算成兩個
  const length = Array.from(displayName).length;
  if (length >= NAME_LONG_LENGTH) return ' player-row__name--long';
  if (length >= NAME_MEDIUM_LENGTH) return ' player-row__name--medium';
  return '';
}

const CHOOSING_CHARACTER_TEXT = '未選擇角色';

interface PlayerRowProps {
  member: LobbyMember;
  isGm: boolean;
  /** 這一列是目前使用者自己：紫底標示，螢幕閱讀器會讀到「（你）」。 */
  isCurrentUser?: boolean;
  /** 顯示選的角色名字和立繪（PL 大廳）；還沒選角色顯示「未選擇角色」。GM 那列一律顯示暱稱和大頭貼。 */
  isShowingCharacterName?: boolean;
  /** 有傳時右上角顯示 ✕，點了由 GM 踢除這位玩家（GM 大廳）。 */
  onKick?: () => void;
}

export default function PlayerRow({
  member,
  isGm,
  isCurrentUser = false,
  isShowingCharacterName = false,
  onKick,
}: PlayerRowProps) {
  const isCharacterRow = isShowingCharacterName && !isGm;
  const isChoosingCharacter = isCharacterRow && member.characterName === null;
  const shownName = isCharacterRow
    ? (member.characterName ?? CHOOSING_CHARACTER_TEXT)
    : member.displayName;
  // PL 大廳的玩家列用角色立繪當頭像；GM 那列用帳號大頭貼
  const avatarUrl = isCharacterRow ? member.characterPortraitUrl : member.avatarUrl;
  const nameSizeClass = isChoosingCharacter
    ? ' player-row__name--choosing'
    : getNameSizeClass(shownName);
  return (
    <li className={`player-row${isCurrentUser ? ' player-row--self' : ''}`}>
      <span className="player-row__avatar-wrap">
        {avatarUrl ? (
          <img className="player-row__avatar" src={avatarUrl} alt="" />
        ) : (
          <span
            className={`player-row__avatar${isChoosingCharacter ? ' player-row__avatar--choosing' : ''}`}
            aria-hidden="true"
          >
            {isChoosingCharacter && <span className="player-row__avatar-mark">?</span>}
          </span>
        )}
        {member.presenceKnown !== false && <span
          className={`player-row__presence${member.isOnline ? ' player-row__presence--online' : ''}`}
          aria-hidden="true"
        />}
      </span>

      <span className="player-row__info">
        <span className={`player-row__badge player-row__badge--${isGm ? 'gm' : 'pl'}`}>
          {isGm ? 'GM' : 'PL'}
        </span>
        <NameTooltip
          fullName={shownName}
          isGm={isGm}
          className={`player-row__name${nameSizeClass}`}
          isFocusable={nameSizeClass !== '' && !isChoosingCharacter}
        >
          {shownName}
        </NameTooltip>
        {/* 螢幕閱讀器文字放在名字外面：放在裡面時 Safari 會把它算進兩行截斷，多出假的「…」。
            畫面上顯示角色名字時，暱稱留給螢幕閱讀器，才知道是哪位玩家 */}
        {isCharacterRow && <span className="visually-hidden">（玩家 {member.displayName}）</span>}
        {isCurrentUser && <span className="visually-hidden">（你）</span>}
        {member.presenceKnown !== false && <span className="visually-hidden">{member.isOnline ? '，在線' : '，離線'}</span>}
      </span>

      {!isGm && member.isReady && <span className="player-row__ready">已準備</span>}
      {onKick && (
        <button
          type="button"
          className="player-row__kick"
          aria-label={`踢除 ${member.characterName ?? member.displayName}`}
          title="踢除玩家"
          onClick={onKick}
        >
          ✕
        </button>
      )}
    </li>
  );
}

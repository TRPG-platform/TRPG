import type { LobbyCharacter } from '../../../data/roomLobby';
import { formatStat } from '../lobbyFormat';
import './CharacterLibraryList.css';

// 「角色庫」分頁：列出自己的角色，點一下就選定為本次使用的角色。
// GM 開啟「禁止PL使用既有角色」時，既有角色全部反黑不能選，只有在大廳新建的角色可以選。
// 正在其他房間使用的角色也反黑不能選（#151）：照片貼「使用中」緞帶（同「我的角色」頁），職業那一行最右邊標灰框「房號 X」。
// 選定的角色加紫色外框，職業那一行最右邊標金框「已選擇」。

interface CharacterLibraryListProps {
  /** 目前這間房間的房號；角色被選在這間房間不算「其他房間使用中」。 */
  roomCode: string;
  characters: LobbyCharacter[];
  selectedId: string | null;
  /** GM 開啟「禁止PL使用既有角色」。 */
  isExistingDisallowed: boolean;
  /** 在這個大廳裡新建的角色，禁止既有角色時仍可選。 */
  newCharacterIds: string[];
  onSelect: (characterId: string) => void;
  /** 已準備時不能換角色（room-lobby「Ready state」）。 */
  isSelectionLocked?: boolean;
}

export default function CharacterLibraryList({
  roomCode,
  characters,
  selectedId,
  isExistingDisallowed,
  newCharacterIds,
  onSelect,
  isSelectionLocked = false,
}: CharacterLibraryListProps) {
  return (
    <>
      {/* TODO：角色和成員都有建立／加入時間後，改用時間判斷哪些是加入房間後才建立的角色 */}
      {isExistingDisallowed && (
        <p className="character-library__notice">
          GM 已禁止使用既有角色，請按「建立新角色」或「使用範例角色」新增本次使用的角色
        </p>
      )}

      {isSelectionLocked && (
        <p className="character-library__notice">已準備，取消準備後才能更換角色</p>
      )}

      {characters.length === 0 ? (
        <p className="character-library__empty">還沒有角色，請按「建立新角色」；第一次玩可以按「使用範例角色」。</p>
      ) : (
        <ul className="character-library">
          {characters.map((character) => {
            const isSelected = character.id === selectedId;
            const isDisallowed = isExistingDisallowed && !newCharacterIds.includes(character.id);
            const inUseRoomCode =
              character.inUseRoomCode && character.inUseRoomCode !== roomCode.toUpperCase()
                ? character.inUseRoomCode
                : null;
            const isReadyLocked = isSelectionLocked && !isSelected;
            const isLocked = isDisallowed || inUseRoomCode !== null || isReadyLocked;
            let lockedReason: string | undefined;
            if (isReadyLocked) lockedReason = '已準備，取消準備後才能更換角色';
            else if (inUseRoomCode) lockedReason = `這個角色正在其他房間使用（房號 ${inUseRoomCode}）`;
            else if (isDisallowed) lockedReason = 'GM 已禁止使用既有角色';
            return (
              <li key={character.id}>
                <button
                  type="button"
                  className="character-library__item"
                  aria-pressed={isSelected}
                  disabled={isLocked}
                  title={lockedReason}
                  onClick={() => onSelect(character.id)}
                >
                  <span className="character-library__portrait-wrap">
                    {character.portraitUrl ? (
                      <img
                        className="character-library__portrait"
                        src={character.portraitUrl}
                        alt=""
                      />
                    ) : (
                      <span className="character-library__portrait" aria-hidden="true" />
                    )}
                    {inUseRoomCode && (
                      <span className="character-library__ribbon" aria-hidden="true">
                        <span>使用中</span>
                      </span>
                    )}
                  </span>
                  <span className="character-library__info">
                    <span className="character-library__name">{character.name}</span>
                    <span className="character-library__meta">
                      <span className="character-library__occupation">{character.occupation}</span>
                      {inUseRoomCode && (
                        <span className="character-library__tag character-library__tag--room">
                          房號 {inUseRoomCode}
                        </span>
                      )}
                      {isSelected && (
                        <span className="character-library__tag character-library__tag--selected">
                          已選擇
                        </span>
                      )}
                    </span>
                    <span className="character-library__stats">
                      <span className="character-library__stat">
                        HP {formatStat(character.hp, character.hpMax)}
                      </span>
                      <span className="character-library__stat">
                        SAN {formatStat(character.san, character.sanMax)}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

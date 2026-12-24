import type { LobbyMember } from '../../../data/roomLobby';
import PlayerRow from './PlayerRow';
import './PlayerList.css';

// 房間大廳玩家列表（room-lobby「Lobby overview」），GM 和 PL 共用。列表超過高度時可以上下滑動。
// isTwoColumns（GM 大廳）：GM 一列在上方，玩家分左右兩欄，依序左、右、左、右排；
// 沒滿的位置不畫東西，人少時列表比較矮，放得下就不會出現捲軸。
// 玩家列顯示選的角色名字和立繪，還沒選顯示「未選擇角色」（和 PL 大廳一樣）。

interface PlayerListProps {
  /** GM 排第一。 */
  members: LobbyMember[];
  gmId: string;
  /** 不含 GM 的玩家人數。 */
  playerCount: number;
  maxPlayers: number;
  isTwoColumns?: boolean;
  /** 有傳時，這位成員那一列會標示成「我自己」（PL 大廳用）。 */
  currentUserId?: string;
  /** PL 大廳的單排列表：玩家列顯示選的角色名字，還沒選顯示「未選擇角色」；GM 那列照樣顯示暱稱和大頭貼。
   *  GM 大廳的兩排列表一律顯示角色名字。 */
  isShowingCharacterNames?: boolean;
  /** 有傳時，GM 大廳每位玩家右上角顯示踢除的 ✕。 */
  onKick?: (member: LobbyMember) => void;
}

export default function PlayerList({
  members,
  gmId,
  playerCount,
  maxPlayers,
  isTwoColumns = false,
  currentUserId,
  isShowingCharacterNames = false,
  onKick,
}: PlayerListProps) {
  if (isTwoColumns) {
    const gm = members.find((member) => member.userId === gmId);
    const others = members.filter((member) => member.userId !== gmId);
    return (
      <section className="player-list player-list--two-columns" aria-labelledby="player-list-title">
        <h2 id="player-list-title" className="player-list__title">
          玩家（{playerCount}/{maxPlayers}）
        </h2>
        <div className="player-list__body" tabIndex={0}>
          {gm && (
            <ul className="player-list__gm" aria-label="GM">
              <PlayerRow member={gm} isGm />
            </ul>
          )}
          <ul className="player-list__grid" aria-label="玩家">
            {others.map((member) => (
              <PlayerRow
                key={member.userId}
                member={member}
                isGm={false}
                isShowingCharacterName
                onKick={onKick && (() => onKick(member))}
              />
            ))}
          </ul>
        </div>
      </section>
    );
  }

  return (
    <section className="player-list" aria-labelledby="player-list-title">
      <h2 id="player-list-title" className="player-list__title">
        玩家（{playerCount}/{maxPlayers}）
      </h2>
      <ul className="player-list__items" tabIndex={0} aria-label="房間成員">
        {members.map((member) => (
          <PlayerRow
            key={member.userId}
            member={member}
            isGm={member.userId === gmId}
            isCurrentUser={member.userId === currentUserId}
            isShowingCharacterName={isShowingCharacterNames}
          />
        ))}
      </ul>
    </section>
  );
}

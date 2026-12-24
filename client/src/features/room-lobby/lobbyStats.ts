import type { LobbyMember, RoomLobbyState } from '../../data/roomLobby';
import type { RoomStateSnapshot } from '../../data/roomState';

export interface LobbyStats {
  gm: LobbyMember | undefined;
  /** 不含 GM。 */
  players: LobbyMember[];
  /** GM 排第一，其餘照加入順序。 */
  sortedMembers: LobbyMember[];
  readyCount: number;
  /** 至少一位玩家，而且全部玩家都已準備（room-lobby「Start the game」）。 */
  canStart: boolean;
}

export function getLobbyStats(room: RoomLobbyState['room']): LobbyStats {
  const gm = room.members.find((member) => member.userId === room.gmId);
  const players = room.members.filter((member) => member.userId !== room.gmId);
  const readyCount = players.filter((player) => player.isReady).length;

  return {
    gm,
    players,
    sortedMembers: gm ? [gm, ...players] : players,
    readyCount,
    canStart: players.length > 0 && readyCount === players.length,
  };
}

/**
 * 我原本選的角色是不是被「禁止玩家使用既有角色」取消了（room-lobby「Choose a character for this game」）。
 * 玩家自己只能換角色、不能清空，所以「原本有選，現在沒有」而且開關是開的，就是被取消。
 */
export function wasExistingCharacterCancelled(
  previousCharacterId: string | null,
  state: {
    room: { settings: Pick<RoomStateSnapshot['room']['settings'], 'disallowExistingCharacters'> };
    members: readonly Pick<RoomStateSnapshot['members'][number], 'userId' | 'characterId'>[];
    currentUserId: string;
  },
): boolean {
  if (!previousCharacterId || !state.room.settings.disallowExistingCharacters) return false;
  const me = state.members.find((member) => member.userId === state.currentUserId);
  return me !== undefined && me.characterId === null;
}

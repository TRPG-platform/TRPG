// 房間玩家人數上限（不含 GM）。後端 server/src/room-api.ts 和資料庫也會檢查同樣的範圍。

export const MAX_ROOM_PLAYERS = 10;

/** 劇本沒有填人數時的預設上限。 */
const FALLBACK_MAX_PLAYERS = 4;

/** 選好劇本後先帶入的人數上限：劇本的最多人數，限制在 1–10。 */
export function defaultMaxPlayers(playerMax: number | null): number {
  if (playerMax === null) return FALLBACK_MAX_PLAYERS;
  return Math.min(MAX_ROOM_PLAYERS, Math.max(1, playerMax));
}

/** 選單旁的說明：沒改時說明數字從哪來，改過時提醒劇本建議的人數。 */
export function maxPlayersHint(
  maxPlayers: number,
  script: { playerMin: number | null; playerMax: number | null },
): string {
  const { playerMin, playerMax } = script;
  if (playerMax === null) return '劇本沒有填適用人數，不含 GM';
  if (maxPlayers === defaultMaxPlayers(playerMax)) return '已帶入劇本的人數上限，不含 GM';
  const range = playerMin === null || playerMin === playerMax ? `${playerMax}` : `${playerMin}–${playerMax}`;
  return `劇本建議 ${range} 人，不含 GM`;
}

// ============================================================
// 權限規則（純函式，好寫測試）
// 規格 room-chat「Whisper messages」
// 開會決定（2026-12-06）：GM 看不到別人的私訊；GM 只能刪主要頻道的訊息
// ============================================================

export interface RoomRules {
  gmId: string;
  allowGmToPlayerWhispers: boolean;
  allowPlayerToPlayerWhispers: boolean;
}

/** 能不能私訊這個人 */
export function canWhisper(rules: RoomRules, senderId: string, recipientId: string): boolean {
  if (senderId === recipientId) return false;
  if (recipientId === rules.gmId) return true; // 玩家 → GM：永遠可以
  if (senderId === rules.gmId) return rules.allowGmToPlayerWhispers; // GM → 玩家
  return rules.allowPlayerToPlayerWhispers; // 玩家 → 玩家
}

/** 這則訊息，viewer 看不看得到（主要頻道、場外大家都看得到；私訊只有對話雙方，GM 也一樣） */
export function canSeeMessage(
  rules: RoomRules,
  viewerId: string,
  message: { channel: string; senderId: string; recipientId: string | null },
): boolean {
  if (message.channel !== 'whisper') return true;
  return viewerId === message.senderId || viewerId === message.recipientId;
}

/** viewer 能不能刪這則訊息：自己的都能刪；GM 另外可以刪主要頻道裡別人的訊息 */
export function canDeleteMessage(
  rules: RoomRules,
  viewerId: string,
  message: { channel: string; senderId: string },
): boolean {
  if (message.senderId === viewerId) return true;
  return viewerId === rules.gmId && message.channel === 'main';
}

/** 暗骰的結果，viewer 看不看得到（只有擲骰者和 GM） */
export function canSeeHiddenRoll(rules: RoomRules, viewerId: string, rollerId: string): boolean {
  return viewerId === rules.gmId || viewerId === rollerId;
}

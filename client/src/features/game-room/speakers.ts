import type { RoomApiMessage } from '../../data/roomMessages';

// 發言時在場景上顯示立繪的規則（#213，room-chat「Speaker portraits on the scene」）。
// 同場景由伺服器判斷（isSameScene），這裡只決定顯示誰、站哪一邊。

const MAX_SPEAKERS = 2;

export interface Speaker {
  /** 同一位發言者的 key 一樣；同一個 GM 的不同 NPC 算不同人 */
  key: string;
  side: 'left' | 'right';
  userId: string;
  /** NPC 的名字；玩家是 null，名字和立繪從房間成員讀 */
  npcName: string | null;
  /** 第一次出現的那則訊息，用來讀 NPC 圖片 */
  messageId: string;
  /** 站上場景的順序；再發言時不變，人物才不會左右互換 */
  order: number;
}

/** 訊息的發言者；GM 用自己的身分發言時沒有立繪，回 null */
export function speakerOf(
  message: Pick<RoomApiMessage, 'id' | 'senderId' | 'speakerNpcId' | 'speakerName'>,
  gmId: string,
): Speaker | null {
  const { id, senderId, speakerNpcId, speakerName } = message;
  if (speakerNpcId) {
    return { key: `npc:${speakerNpcId}`, side: 'left', userId: senderId, npcName: speakerName ?? 'NPC', messageId: id, order: 0 };
  }
  if (senderId === gmId) return null;
  return { key: `player:${senderId}`, side: 'right', userId: senderId, npcName: null, messageId: id, order: 0 };
}

/** 加入新的發言者，只留最後兩位。陣列由舊到新排 */
export function addSpeaker(speakers: readonly Speaker[], next: Speaker): Speaker[] {
  const existing = speakers.find((speaker) => speaker.key === next.key);
  const others = speakers.filter((speaker) => speaker.key !== next.key);
  const order = Math.max(0, ...speakers.map((speaker) => speaker.order)) + 1;
  return [...others, existing ?? { ...next, order }].slice(-MAX_SPEAKERS);
}

/** 進房間時補上先前的發言者；讀取期間收到的新發言比較新，排在後面 */
export function restoreSpeakers(
  earlier: readonly Parameters<typeof speakerOf>[0][],
  current: readonly Speaker[],
  gmId: string,
): Speaker[] {
  const restored = earlier.flatMap((message) => speakerOf(message, gmId) ?? []);
  return [...restored, ...current].reduce<Speaker[]>(addSpeaker, []);
}

/** 畫面上由左到右的順序：NPC 在左、玩家在右，同一邊照出現的先後 */
export function inDisplayOrder(speakers: readonly Speaker[]): Speaker[] {
  return [...speakers].sort((a, b) => (a.side === b.side ? a.order - b.order : a.side === 'left' ? -1 : 1));
}

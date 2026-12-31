import type { RoomApiMessage } from '../../data/roomMessages';

// 發言時在場景上顯示立繪的規則（#213，room-chat「Speaker portraits on the scene」）。
// 同場景由伺服器判斷（isSameScene），這裡只決定顯示誰、站哪一邊。

/** NPC（左）和玩家（右）分開計算，互相不會擠掉；和伺服器的 scene-speakers.ts 一致 */
const MAX_SPEAKERS = { left: 1, right: 2 } as const;

export interface Speaker {
  /** 同一位發言者的 key 一樣；同一個 GM 的不同 NPC 算不同人 */
  key: string;
  side: 'left' | 'right';
  userId: string;
  /** 哪一位 NPC；玩家是 null */
  npcId: string | null;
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
    return { key: `npc:${speakerNpcId}`, side: 'left', userId: senderId, npcId: speakerNpcId, npcName: speakerName ?? 'NPC', messageId: id, order: 0 };
  }
  if (senderId === gmId) return null;
  return { key: `player:${senderId}`, side: 'right', userId: senderId, npcId: null, npcName: null, messageId: id, order: 0 };
}

/** 加入新的發言者，只留最後一位 NPC 和最後兩位玩家。陣列由舊到新排 */
export function addSpeaker(speakers: readonly Speaker[], next: Speaker): Speaker[] {
  const existing = speakers.find((speaker) => speaker.key === next.key);
  const others = speakers.filter((speaker) => speaker.key !== next.key);
  const order = Math.max(0, ...speakers.map((speaker) => speaker.order)) + 1;
  const all = [...others, existing ?? { ...next, order }];
  const sameSide = all.filter((speaker) => speaker.side === next.side).slice(-MAX_SPEAKERS[next.side]);
  return all.filter((speaker) => speaker.side !== next.side || sameSide.includes(speaker));
}

/**
 * 讀到場景時，照伺服器記下的最後發言者更新立繪。
 * shown：畫面上原本的人，沿用他們的位置；換了場景就傳空的，不把上一個場景的人帶過去。
 * newer：讀取期間收到的新發言，比伺服器回傳的還新。
 * away：已經去別的場景的玩家，拿掉他們留下的立繪。
 */
export function syncSpeakers(
  latest: readonly Parameters<typeof speakerOf>[0][],
  shown: readonly Speaker[],
  newer: readonly Speaker[],
  gmId: string,
  away: readonly string[] = [],
): Speaker[] {
  const stillHere = shown.filter((speaker) => speaker.npcId !== null || !away.includes(speaker.userId));
  const speakers = latest.flatMap((message) => speakerOf(message, gmId) ?? []);
  return [...speakers, ...newer].reduce<Speaker[]>((current, next) => addSpeaker(current, next), stillHere);
}

/** 畫面上由左到右的順序：NPC 在左、玩家在右，同一邊照出現的先後 */
export function inDisplayOrder(speakers: readonly Speaker[]): Speaker[] {
  return [...speakers].sort((a, b) => (a.side === b.side ? a.order - b.order : a.side === 'left' ? -1 : 1));
}

/**
 * 每位 NPC 用哪一則訊息讀圖片：NPC 編號 → 畫面上最舊那一則的 id。
 * 圖片只能透過訊息讀取；同一位 NPC 共用同一個網址，才不會每則發言都重新下載。
 */
export function npcImageMessages(messages: readonly Pick<RoomApiMessage, 'id' | 'speakerNpcId'>[]): Map<string, string> {
  const result = new Map<string, string>();
  for (const { id, speakerNpcId } of messages) {
    if (speakerNpcId && !result.has(speakerNpcId)) result.set(speakerNpcId, id);
  }
  return result;
}

/** 每位 NPC 的頭像要露出圖片的哪一部分；GM 中途調整過時，以最新的發言為準 */
export function npcImagePositions(messages: readonly Pick<RoomApiMessage, 'speakerNpcId' | 'speakerImagePosition'>[]) {
  return new Map(messages.flatMap(({ speakerNpcId, speakerImagePosition }) => speakerNpcId ? [[speakerNpcId, speakerImagePosition] as const] : []));
}

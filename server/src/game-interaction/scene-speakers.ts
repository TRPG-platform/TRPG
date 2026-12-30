// ============================================================
// 每個場景最後發言的一位 NPC 和兩位玩家：進房間或重新整理時，用來補上場景上的立繪（#213）
// 只記在記憶體，伺服器重開後清空，等下一次發言才會再出現。
// 每個場景最多三筆，用完不用特別清。
// ============================================================
import type { Message } from './types.js';

export type SceneSpeaker = Pick<Message, 'id' | 'senderId' | 'speakerNpcId' | 'speakerName'>;

/** NPC 和玩家分開計算，互相不會擠掉 */
const MAX_NPCS = 1;
const MAX_PLAYERS = 2;
/** 房間 id → 場景背景 id（還沒有場景是 null）→ 發言者，由舊到新 */
const rooms = new Map<string, Map<string | null, SceneSpeaker[]>>();

const isSameSpeaker = (a: SceneSpeaker, b: SceneSpeaker) =>
  a.senderId === b.senderId && a.speakerNpcId === b.speakerNpcId;

/** 記下在這個場景發言的人；同一人再發言只算一位，移到最新 */
export function rememberSpeaker(backgroundAssetId: string | null, message: Message) {
  const { id, roomId, senderId, speakerNpcId, speakerName } = message;
  const next = { id, senderId, speakerNpcId, speakerName };
  const scenes = rooms.get(roomId) ?? new Map<string | null, SceneSpeaker[]>();
  rooms.set(roomId, scenes);
  const others = (scenes.get(backgroundAssetId) ?? []).filter((speaker) => !isSameSpeaker(speaker, next));
  const isNpc = (speaker: SceneSpeaker) => speaker.speakerNpcId !== null;
  const sameKind = [...others, next].filter((speaker) => isNpc(speaker) === isNpc(next))
    .slice(isNpc(next) ? -MAX_NPCS : -MAX_PLAYERS);
  scenes.set(backgroundAssetId, [...others, next].filter((speaker) => isNpc(speaker) !== isNpc(next) || sameKind.includes(speaker)));
}

/** 訊息刪除時一起拿掉，不留下讀不到圖片的發言者 */
export function forgetSpeech(roomId: string, messageId: string) {
  for (const [scene, speakers] of rooms.get(roomId) ?? []) {
    rooms.get(roomId)?.set(scene, speakers.filter((speaker) => speaker.id !== messageId));
  }
}

/** 玩家去了別的場景：拿掉他在其他場景留下的立繪，回來後再發言才會出現 */
export function forgetPlayer(roomId: string, userId: string, currentSceneId: string) {
  const scenes = rooms.get(roomId);
  for (const [scene, speakers] of scenes ?? []) {
    if (scene === currentSceneId) continue;
    scenes?.set(scene, speakers.filter((speaker) => speaker.speakerNpcId !== null || speaker.senderId !== userId));
  }
}

/** 這個場景最後的發言者，由舊到新；呼叫端只能傳入讀取者自己所在的場景 */
export function recentSpeakers(roomId: string, backgroundAssetId: string | null): SceneSpeaker[] {
  return rooms.get(roomId)?.get(backgroundAssetId) ?? [];
}

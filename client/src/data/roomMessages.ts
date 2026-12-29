import type { ImagePosition, Message } from '@takoyaki/shared';
import { previewImageUrl } from '../features/team-preview/previewMode';

/** 遊戲互動 API 的單一收件人格式，待團隊統一後與 shared 的訊息格式合併。 */
export type RoomApiMessage = Omit<Message, 'channel' | 'recipientIds'> & {
  channel: 'main' | 'ooc' | 'whisper' | 'clue';
  recipientId: string | null;
  speakerNpcId: string | null;
  speakerName: string | null;
  /** 發言 NPC 的圖片要露出哪一部分；GM 沒調整過時沒有這個欄位 */
  speakerImagePosition?: ImagePosition;
  /** 有沒有附圖；圖片網址用 roomMessageImageUrl 取得 */
  hasImage: boolean;
};

const base = (code: string) => `/api/v1/rooms/${encodeURIComponent(code)}`;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init).catch((error: unknown) => {
    // 連不上伺服器時，瀏覽器丟的是英文的 TypeError（例如 Failed to fetch）；和登入頁顯示同一句
    if (error instanceof TypeError) throw new Error('無法連線至伺服器，請檢查網路後再試。');
    throw error;
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? '訊息操作失敗，請稍後再試。');
  }
  return response.json() as Promise<T>;
}

/** 一次最多 50 則，由舊到新；有傳 before（訊息 id）時，讀比那一則更早的訊息。 */
export function listRoomMessages(code: string, channel: RoomApiMessage['channel'], userId: string, peerId?: string, signal?: AbortSignal, before?: string) {
  const query = new URLSearchParams({ channel });
  if (before) query.set('before', before);
  if (channel === 'whisper' && peerId) query.set('participants', `${userId},${peerId}`);
  return request<RoomApiMessage[]>(`${base(code)}/messages?${query}`, { signal });
}

/** 聊天附圖的限制，和後端一致 */
export const CHAT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const MAX_CHAT_IMAGE_BYTES = 5 * 1024 * 1024;

export function sendRoomMessage(code: string, channel: RoomApiMessage['channel'], body: string, recipientId?: string, speakerNpcId?: string, image?: File) {
  const fields = { channel, body, ...(recipientId ? { recipientId } : {}), ...(speakerNpcId ? { speakerNpcId } : {}) };
  if (image) {
    // 有圖片時用 multipart/form-data；瀏覽器會自己加上 content-type
    const form = new FormData();
    Object.entries(fields).forEach(([key, value]) => form.append(key, value));
    form.append('file', image);
    return request<RoomApiMessage>(`${base(code)}/messages`, { method: 'POST', body: form });
  }
  return request<RoomApiMessage>(`${base(code)}/messages`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(fields),
  });
}

/** 訊息附圖的網址（只有看得到這則訊息的人讀得到） */
export function roomMessageImageUrl(code: string, id: string) {
  return previewImageUrl(`${base(code)}/messages/${encodeURIComponent(id)}/image`);
}

/** 發言 NPC 的圖片網址（只有看得到這則訊息的人讀得到；沒有圖片時是 404） */
export function speakerImageUrl(code: string, messageId: string) {
  return previewImageUrl(`${base(code)}/messages/${encodeURIComponent(messageId)}/speaker-image`);
}

/** 編輯訊息文字；removeImage 為 true 時同時移除附圖（文字不能是空的） */
export function editRoomMessage(code: string, id: string, body: string, removeImage = false) {
  return request<RoomApiMessage>(`${base(code)}/messages/${encodeURIComponent(id)}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ body, ...(removeImage ? { removeImage: true } : {}) }),
  });
}

export function deleteRoomMessage(code: string, id: string) {
  return request<RoomApiMessage>(`${base(code)}/messages/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** 僅取得目前登入者參與的私訊對話。 */
export function listWhisperPeers(code: string, signal?: AbortSignal) {
  return request<Array<{ participantIds: [string, string] }>>(`${base(code)}/whisper-threads`, { signal });
}

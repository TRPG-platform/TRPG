import type { Message } from '@takoyaki/shared';

/** 遊戲互動 API 的單一收件人格式，待團隊統一後與 shared 的訊息格式合併。 */
export type RoomApiMessage = Omit<Message, 'channel' | 'recipientIds'> & {
  channel: 'main' | 'ooc' | 'whisper' | 'clue';
  recipientId: string | null;
  speakerNpcId: string | null;
  speakerName: string | null;
};

const base = (code: string) => `/api/v1/rooms/${encodeURIComponent(code)}`;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? '訊息操作失敗，請稍後再試。');
  }
  return response.json() as Promise<T>;
}

export function listRoomMessages(code: string, channel: RoomApiMessage['channel'], userId: string, peerId?: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ channel });
  if (channel === 'whisper' && peerId) query.set('participants', `${userId},${peerId}`);
  return request<RoomApiMessage[]>(`${base(code)}/messages?${query}`, { signal });
}

export function sendRoomMessage(code: string, channel: RoomApiMessage['channel'], body: string, recipientId?: string, speakerNpcId?: string) {
  return request<RoomApiMessage>(`${base(code)}/messages`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ channel, body, ...(recipientId ? { recipientId } : {}), ...(speakerNpcId ? { speakerNpcId } : {}) }),
  });
}

export function editRoomMessage(code: string, id: string, body: string) {
  return request<RoomApiMessage>(`${base(code)}/messages/${encodeURIComponent(id)}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body }),
  });
}

export function deleteRoomMessage(code: string, id: string) {
  return request<RoomApiMessage>(`${base(code)}/messages/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** 僅取得目前登入者參與的私訊對話。 */
export function listWhisperPeers(code: string, signal?: AbortSignal) {
  return request<Array<{ participantIds: [string, string] }>>(`${base(code)}/whisper-threads`, { signal });
}

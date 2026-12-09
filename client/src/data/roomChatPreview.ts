export interface RoomMessage {
  id: string;
  tab: string;
  body: string;
  name: string;
  role: 'GM' | 'PL' | 'NPC';
  npcId?: string;
  image?: string;
  senderId?: string;
  edited?: boolean;
  deleted?: boolean;
  time: number;
}
function prefix(room: string) {
  return `takoyaki.room-message:${room}:`;
}
export function publishPreviewMessage(room: string, actor: 'PL' | 'GM', message: RoomMessage) {
  if (message.tab !== 'main' && message.tab !== 'clues') return;
  if (actor === 'PL' && (message.tab === 'clues' || message.role !== 'PL'))
    throw new Error('沒有發言權限');
  localStorage.setItem(prefix(room) + message.id, JSON.stringify(message));
}
export function readRoomMessages(room: string): RoomMessage[] {
  const entries: RoomMessage[] = [];
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix(room))) continue;
    try {
      const msg = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (
        msg &&
        key === prefix(room) + msg.id &&
        typeof msg.body === 'string' &&
        typeof msg.name === 'string' &&
        Number.isFinite(msg.time) &&
        (msg.tab === 'main' || (msg.tab === 'clues' && msg.role === 'GM'))
      )
        entries.push(msg);
    } catch {
      /* Skip an unreadable preview record. */
    }
  }
  return entries.sort((a, b) => b.time - a.time || b.id.localeCompare(a.id));
}
export function isRoomMessageChange(room: string, key: string | null) {
  return key === null || key.startsWith(prefix(room));
}

export function updatePublicMessage(room: string, message: RoomMessage) {
  const key = prefix(room) + message.id;
  if (!localStorage.getItem(key)) throw new Error('找不到訊息');
  if (message.deleted) localStorage.removeItem(key);
  else localStorage.setItem(key, JSON.stringify(message));
}

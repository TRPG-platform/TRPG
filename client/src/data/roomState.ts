import type { Character, CharacterSummary, Room, ScriptApiSummary } from '@takoyaki/shared';
import { joinRoomSocket } from './roomSocket';

export type RoomStateMember = Room['members'][number] & {
  displayName: string;
  avatarUrl: string | null;
  characterName: string | null;
  characterPortraitUrl: string | null;
  occupation: string | null;
  hp: CharacterSummary['hp'] | null;
  san: CharacterSummary['san'] | null;
  joinedAt: string;
};

/**
 * 訊息、擲骰紀錄的發送者不在房間成員、也不在 departedMembers 裡時顯示的名稱，
 * 也就是刪除帳號的人（user-account「Messages after deleting the account」）。
 */
export const DELETED_USER_NAME = '已刪除的使用者';

export interface RoomStateSnapshot {
  room: Omit<Room, 'members'> & {
    announcement: string | null;
    announcementUpdatedAt: string | null;
    guide: string | null;
    /** 管理員下架的時間（#256）；沒有下架時沒有這個欄位。 */
    hiddenAt?: string;
    /** 下架原因，只有 GM 拿得到。 */
    hiddenReason?: string;
  };
  members: Omit<RoomStateMember, 'isOnline'>[];
  onlineUserIds?: ReadonlySet<string>;
  /** 中途退出、但留下訊息或擲骰紀錄的玩家。 */
  departedMembers: { userId: string; displayName: string }[];
  currentUserId: string;
  eligibleCharacterIds: string[];
  script: ScriptApiSummary | null;
  version: number;
}

/** 訊息、擲骰紀錄發送者的暱稱：成員 → 中途退出的玩家 → 已刪除的使用者。 */
export function senderDisplayName(state: Pick<RoomStateSnapshot, 'members' | 'departedMembers'>, userId: string): string {
  return [...state.members, ...state.departedMembers].find((member) => member.userId === userId)?.displayName ?? DELETED_USER_NAME;
}

/**
 * 場景立繪下的名字：成員先用角色名，沒有角色時用暱稱；中途退出的玩家用暱稱；都找不到就是刪除帳號的人。
 * （room-lobby「Leave the game room」的 Portrait of a player who quit）
 */
export function speakerDisplayName(
  state: {
    members: readonly Pick<RoomStateMember, 'userId' | 'displayName' | 'characterName'>[];
    departedMembers: RoomStateSnapshot['departedMembers'];
  },
  userId: string,
): string {
  const member = state.members.find((item) => item.userId === userId);
  if (member) return member.characterName ?? member.displayName;
  return state.departedMembers.find((item) => item.userId === userId)?.displayName ?? DELETED_USER_NAME;
}

/** 擲骰區（擲骰紀錄、同步動畫、「正在擲骰」提示）顯示的擲骰者：GM 一律顯示「GM」，其他人同場景立繪的名字。 */
export function diceRollerName(
  state: Parameters<typeof speakerDisplayName>[0] & { room: Pick<RoomStateSnapshot['room'], 'gmId'> },
  userId: string,
): string {
  return userId === state.room.gmId ? 'GM' : speakerDisplayName(state, userId);
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? `房間請求失敗（HTTP ${response.status}）。`);
  }
  return response.json() as Promise<T>;
}

const roomPath = (code: string) => `/api/v1/rooms/${encodeURIComponent(code.toUpperCase())}`;

export function createRoom(input: {
  scriptId: string;
  ruleSystem: string;
  maxPlayers: number;
  isPublic: boolean;
  scheduledAt?: string;
  settings: Partial<Room['settings']>;
}) {
  return request<{ roomCode: string; id: string }>('/api/v1/rooms', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input),
  });
}

export function joinRoom(code: string) {
  return request<{ status: 'waiting' | 'playing'; alreadyMember: boolean }>(`${roomPath(code)}/join`, { method: 'POST' });
}

export function loadRoomState(code: string, signal?: AbortSignal) {
  return request<RoomStateSnapshot>(`${roomPath(code)}/state`, { signal });
}

export function updateRoomCharacter(code: string, characterId: string) {
  return request<{ ok: true }>(`${roomPath(code)}/character`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ characterId }),
  });
}

export function loadRoomCharacter(code: string, userId: string, signal?: AbortSignal) {
  return request<Character>(`${roomPath(code)}/members/${encodeURIComponent(userId)}/character`, { signal });
}

export function loadRoomCharacterSummary(code: string, userId: string, signal?: AbortSignal) {
  return request<CharacterSummary>(`${roomPath(code)}/members/${encodeURIComponent(userId)}/character/summary`, { signal });
}

export function updateRoomStats(code: string, userId: string, updatedAt: string, changes: Record<string, number>) {
  return request<{ ok: true }>(`${roomPath(code)}/members/${encodeURIComponent(userId)}/stats`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ updatedAt, changes }),
  });
}

export function updateRoomReady(code: string, isReady: boolean) {
  return request<{ ok: true }>(`${roomPath(code)}/ready`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ isReady }),
  });
}

export function startRoom(code: string) {
  return request<{ ok: true }>(`${roomPath(code)}/start`, { method: 'POST' });
}

export function leaveRoom(code: string, isGm: boolean) {
  return request<{ ok: true }>(`${roomPath(code)}/${isGm ? 'disband' : 'leave'}`, { method: 'POST' });
}

/** GM 踢除等待中房間的玩家。 */
export function kickRoomMember(code: string, userId: string) {
  return request<{ ok: true }>(`${roomPath(code)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' });
}

export function updateRoomSettings(code: string, settings: Partial<Room['settings']>) {
  return request<{ ok: true }>(`${roomPath(code)}/settings`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ settings }),
  });
}

export function updateRoomText(code: string, field: 'announcement' | 'guide', body: string | null) {
  return request<{ ok: true }>(`${roomPath(code)}/${field}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body }),
  });
}

export function updateRoomScript(code: string, scriptId: string) {
  return request<{ ok: true }>(`${roomPath(code)}/script`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scriptId }),
  });
}

/** 重連及狀態變更時重新讀取權威狀態，較舊的回應不覆蓋較新的版本。 */
export function subscribeRoomState(
  code: string,
  onState: (snapshot: RoomStateSnapshot) => void,
  onStatus: (status: 'connecting' | 'connected' | 'disconnected' | 'ended' | 'kicked' | 'error') => void,
): () => void {
  let closed = false;
  let ended = false;
  let version = -1;
  let sequence = 0;
  let appliedSequence = 0;
  let latest: RoomStateSnapshot | undefined;
  let onlineUserIds: ReadonlySet<string> | undefined;
  const publish = () => {
    if (!closed && !ended && latest) onState({ ...latest, onlineUserIds });
  };
  const controllers = new Set<AbortController>();
  // 和聊天、擲骰共用同一條連線（#259）
  const room = joinRoomSocket(code);
  const { socket } = room;
  const refresh = async (checkEnded = false) => {
    const request = ++sequence;
    const controller = new AbortController();
    controllers.add(controller);
    try {
      const next = await loadRoomState(code, controller.signal);
      if (closed || ended || controller.signal.aborted) return;
      if (next.room.status === 'ended') {
        ended = true;
        onState(next);
        onStatus('ended');
        socket.disconnect();
        return;
      }
      if (!checkEnded && socket.connected && next.version >= version && request > appliedSequence) {
        appliedSequence = request;
        version = next.version;
        latest = next;
        publish();
        onStatus('connected');
      }
    } catch {
      if (!closed && !controller.signal.aborted) onStatus('error');
    } finally { controllers.delete(controller); }
  };
  room.on('connect', () => { onStatus('connecting'); void refresh(); });
  room.on<string[]>('room.presence', (ids) => {
    if (!socket.connected) return;
    onlineUserIds = new Set(ids);
    publish();
  });
  // 網路恢復或切回分頁：推送可能漏了，確認一次最新狀態
  room.on('resync', () => { void refresh(); });
  room.on('disconnect', () => {
    onlineUserIds = undefined;
    if (!ended) publish();
    latest = undefined;
    for (const controller of controllers) controller.abort();
    if (!closed && !ended) onStatus('disconnected');
  });
  room.on('connect_error', (error: Error) => {
    if (closed || ended) return;
    onStatus('error');
    if (error.message === 'forbidden') void refresh(true);
  });
  room.on('room.event', (event: { type?: unknown; payload?: { status?: unknown } }) => {
    if (event?.type === 'room.kicked') {
      ended = true;
      onStatus('kicked');
      socket.disconnect();
      return;
    }
    if (event?.type !== 'room.updated') return;
    if (event.payload?.status === 'ended') {
      ended = true;
      onStatus('ended');
      socket.disconnect();
      return;
    }
    void refresh();
  });
  onStatus('connecting');
  return () => {
    closed = true;
    for (const controller of controllers) controller.abort();
    room.release();
  };
}

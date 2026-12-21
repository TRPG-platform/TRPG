import { io, type Socket } from 'socket.io-client';
import { previewBackend } from '../features/team-preview/previewMode';

// 同一個房號共用一條 Socket.IO 連線（#259）。
// 房間狀態、聊天、擲骰各自訂閱需要的事件，不再各開一條；最後一個離開時才中斷連線。

type Handler = (...args: never[]) => void;

interface SharedSocket {
  socket: Socket;
  users: number;
  /** 需要補抓時要通知的訂閱者 */
  resyncHandlers: Set<() => void>;
  /** 移除網路恢復／切回分頁的監聽 */
  stopWatching: () => void;
}

const sockets = new Map<string, SharedSocket>();

/** 分頁至少隱藏這麼久，切回來才補抓；只是快速切換分頁就不重新讀取 */
export const RESYNC_HIDDEN_MS = 5000;

/**
 * 推送可能遺失，但連線沒發現自己斷過（網路斷幾秒又恢復、休眠、手機切到背景）。
 * 瀏覽器回報網路恢復，或分頁隱藏一陣子再切回時，呼叫 resync 補抓一次。
 */
function watchForResync(resync: () => void) {
  const page = (globalThis as { document?: Document }).document;
  if (typeof globalThis.addEventListener !== 'function' || !page) return () => {};
  let hiddenAt: number | null = page.visibilityState === 'hidden' ? Date.now() : null;
  const onVisibility = () => {
    if (page.visibilityState === 'hidden') {
      hiddenAt ??= Date.now();
      return;
    }
    const wasHiddenAt = hiddenAt;
    hiddenAt = null;
    if (wasHiddenAt !== null && Date.now() - wasHiddenAt >= RESYNC_HIDDEN_MS) resync();
  };
  globalThis.addEventListener('online', resync);
  page.addEventListener('visibilitychange', onVisibility);
  return () => {
    globalThis.removeEventListener('online', resync);
    page.removeEventListener('visibilitychange', onVisibility);
  };
}

export interface RoomSocket {
  /** 共用的連線（判斷 connected、主動中斷用） */
  readonly socket: Socket;
  /**
   * 訂閱事件；release 時自動取消。
   * resync：網路恢復或切回分頁時通知，重新讀取一次最新資料。
   * 只在連線中通知；還沒連上時不用，連上後的 connect 本來就會讀取。
   */
  on(event: 'connect' | 'disconnect' | 'resync', handler: () => void): void;
  on(event: 'connect_error', handler: (error: Error) => void): void;
  on<T>(event: 'room.event' | 'room.presence', handler: (event: T) => void): void;
  /** 不再使用這條連線 */
  release(): void;
}

/**
 * 取得這個房號的共用連線。
 * 連線已經連上時，晚加入的訂閱者也會收到一次 connect，才能照常讀取最新資料。
 */
export function joinRoomSocket(code: string): RoomSocket {
  let shared = sockets.get(code);
  if (!shared) {
    // 測試網站的預覽模式改用假後端的連線（只在測試網站分支）
    const socket = (previewBackend.hooks?.socket(code) as Socket | undefined)
      ?? io({ auth: { roomCode: code }, autoConnect: false });
    const resyncHandlers = new Set<() => void>();
    const stopWatching = watchForResync(() => {
      if (!socket.connected) return;
      for (const handler of [...resyncHandlers]) handler();
    });
    shared = { socket, users: 0, resyncHandlers, stopWatching };
    sockets.set(code, shared);
  }
  const current = shared;
  current.users += 1;
  const { socket } = current;
  const handlers: [string, Handler][] = [];
  const resyncHandlers: (() => void)[] = [];
  let released = false;

  const room: RoomSocket = {
    socket,
    on(event: string, handler: Handler) {
      if (released) return;
      if (event === 'resync') {
        resyncHandlers.push(handler as () => void);
        current.resyncHandlers.add(handler as () => void);
        return;
      }
      handlers.push([event, handler]);
      socket.on(event, handler as never);
      if (event === 'connect' && socket.connected) {
        queueMicrotask(() => { if (!released && socket.connected) (handler as () => void)(); });
      }
    },
    release() {
      if (released) return;
      released = true;
      for (const [event, handler] of handlers) socket.off(event, handler as never);
      for (const handler of resyncHandlers) current.resyncHandlers.delete(handler);
      current.users -= 1;
      if (current.users === 0) {
        current.stopWatching();
        socket.disconnect();
        if (sockets.get(code) === current) sockets.delete(code);
      }
    },
  };
  // 還沒連（或被房間狀態主動中斷過）就連線；已經在連的不用重複
  queueMicrotask(() => { if (!released && !socket.active) socket.connect(); });
  return room;
}

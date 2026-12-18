import { io, type Socket } from 'socket.io-client';

// 同一個房號共用一條 Socket.IO 連線（#259）。
// 房間狀態、聊天、擲骰各自訂閱需要的事件，不再各開一條；最後一個離開時才中斷連線。

type Handler = (...args: never[]) => void;

interface SharedSocket {
  socket: Socket;
  users: number;
}

const sockets = new Map<string, SharedSocket>();

export interface RoomSocket {
  /** 共用的連線（判斷 connected、主動中斷用） */
  readonly socket: Socket;
  /** 訂閱事件；release 時自動取消 */
  on(event: 'connect' | 'disconnect', handler: () => void): void;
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
    shared = { socket: io({ auth: { roomCode: code }, autoConnect: false }), users: 0 };
    sockets.set(code, shared);
  }
  const current = shared;
  current.users += 1;
  const { socket } = current;
  const handlers: [string, Handler][] = [];
  let released = false;

  const room: RoomSocket = {
    socket,
    on(event: string, handler: Handler) {
      if (released) return;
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
      current.users -= 1;
      if (current.users === 0) {
        socket.disconnect();
        if (sockets.get(code) === current) sockets.delete(code);
      }
    },
  };
  // 還沒連（或被房間狀態主動中斷過）就連線；已經在連的不用重複
  queueMicrotask(() => { if (!released && !socket.active) socket.connect(); });
  return room;
}

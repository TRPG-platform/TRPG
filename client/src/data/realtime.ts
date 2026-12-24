import { io, type Socket } from 'socket.io-client';
import type { RealtimePreviewEvent } from '@takoyaki/shared';
export type RoomPreviewConnection = Socket;

export function connectRoomPreview(roomCode: string, onEvent: (event: RealtimePreviewEvent) => void): Socket {
  const socket = io({ auth: { roomCode }, autoConnect: false });
  socket.on('room.event', onEvent);
  socket.connect();
  return socket;
}

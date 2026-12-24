import type { RouteObject } from 'react-router';
import { JoinRoomPage } from './JoinRoomPage';
import './join-room.css';

export default [
  { path: '/join', element: <JoinRoomPage /> },
  { path: '/join/:roomCode', element: <JoinRoomPage /> },
] satisfies RouteObject[];

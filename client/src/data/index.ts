import type { HealthResponse } from '@takoyaki/shared';
import { resolveDataSource } from './config';
import { createGameRoomPreview } from './gameRoomMock';
import { sampleCharacter, sampleRoom, sampleScript } from './mock';
import { isTeamPreview, previewBackend } from '../features/team-preview/previewMode';

// 測試網站的預覽模式一律用假資料（只在測試網站分支）
export const dataSource: 'mock' | 'api' = isTeamPreview ? 'mock' : resolveDataSource(import.meta.env.VITE_DATA_SOURCE);

export async function readData<T>(
  path: `/api/${string}`,
  getMockData: () => T,
  signal?: AbortSignal,
): Promise<T> {
  // 預覽模式的假遊戲房由假後端回答，其他照 mock 模式
  if (dataSource === 'mock' && !previewBackend.hooks?.handles(path)) return getMockData();

  const response = await fetch(path, { signal });
  if (!response.ok) {
    throw new Error(`讀取 ${path} 失敗（HTTP ${response.status}）。`);
  }
  return (await response.json()) as T;
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return readData('/api/health', () => ({ ok: true }), signal);
}

// The starter page displays these fixtures only in mock mode.
export function getMockPreview() {
  return dataSource === 'mock'
    ? structuredClone({ script: sampleScript, character: sampleCharacter, room: sampleRoom })
    : null;
}

export type { GameRoomPreview } from './gameRoomMock';

export function getGameRoomPreview() {
  return dataSource === 'mock' ? createGameRoomPreview() : null;
}

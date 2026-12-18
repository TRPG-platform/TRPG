import type { SessionLog, SessionLogInclude } from '@takoyaki/shared';
import { readData } from '.';
import { sampleSessionLog } from './mock';

/** 讀匯出團錄的內容；後端只回傳自己看得到的，沒有勾選的內容不會送來。 */
export function loadSessionLog(
  code: string,
  includes: SessionLogInclude[],
  signal?: AbortSignal,
): Promise<SessionLog> {
  const query = includes.length > 0 ? `?include=${includes.join(',')}` : '';
  return readData(
    `/api/v1/rooms/${encodeURIComponent(code)}/session-log${query}`,
    () => mockSessionLog(code, includes),
    signal,
  );
}

/** 假資料也照勾選的內容過濾，和後端一樣 */
function mockSessionLog(roomCode: string, includes: SessionLogInclude[]): SessionLog {
  const hasChannel = (channel: string) =>
    channel === 'main' || channel === 'clue' || includes.some((item) => item === channel);
  return {
    ...structuredClone(sampleSessionLog),
    roomCode,
    exportedAt: new Date().toISOString(),
    entries: sampleSessionLog.entries.filter((entry) => entry.kind === 'roll' || hasChannel(entry.channel)),
    note: includes.includes('note') ? sampleSessionLog.note : null,
  };
}

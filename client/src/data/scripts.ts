import type { ImagePosition, Script, ScriptApiList, ScriptApiSummary } from '@takoyaki/shared';
import { dataSource, readData } from './index';

/** GM 讀取自己房間劇本中的 NPC，不向玩家公開劇本內容。 */
export async function listRoomScriptNpcs(roomCode: string, signal?: AbortSignal) {
  return readData<Array<{ id: string; name: string; imageUrl: string | null; imagePosition: ImagePosition | null }>>(
    `/api/v1/rooms/${encodeURIComponent(roomCode)}/messages/speakers`,
    () => [],
    signal,
  );
}

// 「我的劇本」清單（script-library）。房間大廳的 GM 選劇本會用到。
// api 模式讀 GET /api/v1/scripts（分頁讀完）。
// mock 模式沿用劇本庫頁（pages/scriptSamples.ts）的六本範例，封面在 public/script-covers/。

const updatedAt = '2026-11-12T10:32:00Z';

function sample(
  id: string,
  cover: string,
  fields: Omit<Script, 'id' | 'ownerId' | 'coverUrl' | 'updatedAt'>,
): Script {
  return { id, ownerId: 'user-gm', coverUrl: `/script-covers/${cover}.webp`, updatedAt, ...fields };
}

export const mockScripts: Script[] = [
  sample('script-night-library', 'library', {
    title: '夜行的圖書館',
    ruleSystem: 'CoC 7e',
    playerMin: 3,
    playerMax: 5,
    sceneCount: 6,
    estimatedHoursMin: 4,
    estimatedHoursMax: 6,
    tags: ['新手友善', '恐怖', '調查'],
    synopsis: '在沉寂的深夜，圖書館的燈再度亮起。塵封的書頁中，究竟藏著什麼不該被翻開的真相……？',
    status: 'completed',
  }),
  sample('script-glass-greenhouse', 'greenhouse', {
    title: '玻璃溫室的花',
    ruleSystem: 'CoC 7e',
    playerMin: 3,
    playerMax: 4,
    sceneCount: 4,
    estimatedHoursMin: 3,
    estimatedHoursMax: 4,
    tags: ['現代', '日常', '情感'],
    synopsis: '溫室裡的花每到午夜就換一種顏色。照顧它的老園丁，已經三天沒有出現了。',
    status: 'draft',
  }),
  sample('script-under-snow', 'snow', {
    title: '白雪之下',
    ruleSystem: 'CoC 6e',
    playerMin: 3,
    playerMax: 5,
    sceneCount: 5,
    estimatedHoursMin: 5,
    estimatedHoursMax: 7,
    tags: ['奇幻', '冒險', '生存'],
    synopsis: '暴風雪封住了山路，旅館裡的每個人都說自己沒有離開過房間。',
    status: 'completed',
  }),
  sample('script-last-station', 'station', {
    title: '終點站的來信',
    ruleSystem: 'CoC 7e',
    playerMin: 2,
    playerMax: 4,
    sceneCount: 3,
    estimatedHoursMin: null,
    estimatedHoursMax: null,
    tags: ['現代', '推理', '信件'],
    synopsis: '一封寄錯站的信，收件人是二十年前就失蹤的站長。',
    status: 'draft',
  }),
  sample('script-deep-observer', 'ocean', {
    title: '海底的觀測者',
    ruleSystem: 'CoC 7e',
    playerMin: 3,
    playerMax: 5,
    sceneCount: 4,
    estimatedHoursMin: 4,
    estimatedHoursMax: 5,
    tags: ['調查', '懸疑'],
    synopsis: '深海研究站傳回最後一段訊號：「它在看著我們。」',
    status: 'in-progress',
  }),
  sample('script-final-stage', 'stage', {
    title: '最後的舞台',
    ruleSystem: 'CoC 7e',
    playerMin: 4,
    playerMax: 6,
    sceneCount: 5,
    estimatedHoursMin: 4,
    estimatedHoursMax: 6,
    tags: ['表演', '懸疑'],
    synopsis: '謝幕之後，主角沒有走下舞台。觀眾席的燈，也一直沒有亮起。',
    status: 'completed',
  }),
];

/** 目前使用者（GM）的劇本，供大廳選劇本。 */
export async function listMyScripts(signal?: AbortSignal): Promise<(Script | ScriptApiSummary)[]> {
  if (dataSource === 'mock') return structuredClone(mockScripts);
  const result: ScriptApiSummary[] = [];
  let page = 1;
  while (true) {
    const data = await readData<ScriptApiList>(`/api/v1/scripts?page=${page}&pageSize=100`, () => { throw new Error('無法讀取劇本'); }, signal);
    result.push(...data.items);
    if (result.length >= data.total || data.items.length === 0) return result;
    page += 1;
  }
}

import { dataSource } from './index';
import { assignSceneChapters, createScriptDraft, type ScriptEditorDraft, type ScriptScene, type ScriptNpc } from './scriptLibrary';
import type { ScriptApiSummary, ScriptApiDetail, ScriptApiList, ScriptApiFavorites } from '@takoyaki/shared';

export const useScriptApi = dataSource === 'api';

async function request(path: string, method = 'GET', body?: unknown, signal?: AbortSignal) {
  const response = await fetch(`/api/v1/scripts${path}`, { method, signal,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new Error(problem?.error?.message ?? `劇本 API 失敗（HTTP ${response.status}）`);
  }
  return response.status === 204 ? null : response.json();
}

export async function loadApiCards(signal?: AbortSignal) {
  // Transitional adapter: retrieve all server pages so existing combined filters,
  // status counts and reload-only favorite ordering remain consistent.
  const items: ScriptApiSummary[] = [];
  let page = 1;
  while (true) {
    const result = await request(`?page=${page}`, 'GET', undefined, signal) as ScriptApiList;
    items.push(...result.items);
    if (items.length >= result.total || result.items.length === 0) break;
    page += 1;
  }
  return items.map((item, index) => ({ id: item.id, cover: item.id, coverUrl: item.coverUrl ?? '',
    title: item.title, rule: item.ruleSystem, players: `${item.playerMin ?? ''}–${item.playerMax ?? ''}`,
    scenes: item.sceneCount ?? 0, tags: item.tags, status: item.status,
    updatedAt: item.updatedAt, createdAt: item.createdAt, savedOrder: -index }));
}

export async function loadApiDraft(id: string, signal?: AbortSignal) {
  const item = await request(`/${encodeURIComponent(id)}`, 'GET', undefined, signal) as ScriptApiDetail;
  if (!item.content) throw new Error('劇本缺少完整內容');
  const empty = createScriptDraft();
  const draft: ScriptEditorDraft = { ...empty, title: item.title, rule: item.ruleSystem,
    category: item.category, synopsis: item.synopsis, cover: item.coverUrl ?? '', tags: item.tags.join('，'),
    playerMin: String(item.playerMin ?? ''), playerMax: String(item.playerMax ?? ''),
    durationMin: String(item.estimatedHoursMin ?? ''), durationMax: String(item.estimatedHoursMax ?? ''),
    chapters: item.content.chapters.length ? item.content.chapters : empty.chapters,
    scenes: assignSceneChapters(item.content.chapters.length ? item.content.chapters : empty.chapters,
      item.content.scenes.map(({ imageUrl, ...entry }) => ({ ...entry, image: imageUrl }))),
    npcs: item.content.npcs.map(({ imageUrl, ...entry }) => ({ ...entry, image: imageUrl })),
  };
  return { draft, times: { createdAt: item.createdAt, updatedAt: item.updatedAt }, error: '' };
}

export async function saveApiDraft(id: string | undefined, draft: ScriptEditorDraft, publish: boolean) {
  const images = [draft.cover, ...draft.scenes.map(s => s.image), ...draft.npcs.map(n => n.image)];
  if (images.some(image => image && /^(script-image:|blob:|data:)/.test(image))) {
    // 舊版本機草稿的圖片存在瀏覽器裡，不能直接存進資料庫
    throw new Error('這份劇本有舊版存在瀏覽器裡的圖片，請移除後重新上傳再儲存。');
  }
  const imageEntry = ({ image, ...entry }: ScriptScene | ScriptNpc) => ({ ...entry, ...(image ? { imageUrl: image } : {}) });
  return await request(id ? `/${encodeURIComponent(id)}` : '', id ? 'PATCH' : 'POST', {
    title: draft.title, ruleSystem: draft.rule, category: draft.category, synopsis: draft.synopsis,
    coverUrl: draft.cover || null, tags: draft.tags.split(/[,，]/).map(t => t.trim()).filter(Boolean),
    playerMin: draft.playerMin ? Number(draft.playerMin) : null, playerMax: draft.playerMax ? Number(draft.playerMax) : null,
    estimatedHoursMin: draft.durationMin ? Number(draft.durationMin) : null,
    estimatedHoursMax: draft.durationMax ? Number(draft.durationMax) : null,
    content: { chapters: draft.chapters, scenes: draft.scenes.map(imageEntry), npcs: draft.npcs.map(imageEntry) }, publish,
  }) as ScriptApiDetail;
}

export async function deleteApiScript(id: string) { await request(`/${encodeURIComponent(id)}`, 'DELETE'); }

export async function loadApiFavorites(signal?: AbortSignal): Promise<string[]> {
  const result = await request('/favorites', 'GET', undefined, signal) as ScriptApiFavorites;
  if (!Array.isArray(result.ids) || result.ids.some(id => typeof id !== 'string')) throw new Error('收藏資料格式不正確');
  return result.ids as string[];
}
export async function saveApiFavorite(id: string, favorite: boolean): Promise<void> {
  await request('/' + encodeURIComponent(id) + '/favorite', favorite ? 'PUT' : 'DELETE');
}

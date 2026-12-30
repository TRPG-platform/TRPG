import type { ImagePosition } from '@takoyaki/shared';
import { scriptSamples } from '../pages/scriptSamples';

// 編輯表單使用字串保存數字輸入；不改動前後端共用的 Script 型別。
export type ScriptLibraryStatus = 'draft' | 'published' | 'in-progress' | 'completed';
export type ScriptEntry = { id: string; name: string; notes: string };
export type ScriptSceneAction = { id: string; action: string; content: string };
export type ScriptScene = ScriptEntry & {
  chapterId?: string;
  parentId?: string | null;
  image?: string;
  actions?: ScriptSceneAction[];
};
export type ScriptNpc = ScriptEntry & { image?: string; imagePosition?: ImagePosition };
export type ScriptAssetType = '背景' | '立繪' | '道具';
export type ScriptAsset = ScriptEntry & { kind?: ScriptAssetType; image?: string };
export type ScriptEditorDraft = {
  title: string;
  rule: string;
  tags: string;
  category: string;
  synopsis: string;
  durationMin: string;
  durationMax: string;
  playerMin: string;
  playerMax: string;
  cover: string;
  chapters: ScriptEntry[];
  scenes: ScriptScene[];
  npcs: ScriptNpc[];
  assets: ScriptAsset[];
  assetMigrationVersion?: 1;
};
type SavedScript = {
  id: string;
  draft: ScriptEditorDraft;
  status: ScriptLibraryStatus;
  updatedAt: string;
  createdAt: string;
  isDeleted?: boolean;
};
export type ScriptLibrarySort = 'updated' | 'created';
const storageKey = 'takoyaki.script-library.records.v1';
const legacyKeys = [
  { id: 'legacy-draft', key: 'takoyaki.script-editor.draft', status: 'draft' },
  { id: 'legacy-published', key: 'takoyaki.script-editor.published', status: 'published' },
] as const;

export function createScriptDraft(): ScriptEditorDraft {
  return {
    title: '', rule: 'CoC 7e', tags: '', category: '調查劇本', synopsis: '',
    durationMin: '', durationMax: '', playerMin: '3', playerMax: '6', cover: '',
    chapters: [{ id: crypto.randomUUID(), name: '第一章', notes: '' }],
    scenes: [], npcs: [], assets: [], assetMigrationVersion: 1,
  };
}

/** Older unassigned scenes belong to the first chapter; children follow their parent. */
export function assignSceneChapters(chapters: ScriptEntry[], scenes: ScriptScene[]): ScriptScene[] {
  const chapterIds = new Set(chapters.map(chapter => chapter.id));
  const fallback = chapters[0]?.id;
  const roots = new Map(scenes.filter(scene => !scene.parentId).map(scene => [scene.id, scene]));
  return scenes.map(scene => {
    const root = scene.parentId ? roots.get(scene.parentId) : scene;
    const chapterId = root?.chapterId ?? fallback;
    if ((scene.chapterId !== undefined && !chapterIds.has(scene.chapterId)) ||
      (scene.chapterId !== undefined && scene.chapterId !== chapterId)) {
      throw new Error('場景所屬章節不正確。');
    }
    return { ...scene, ...(chapterId ? { chapterId } : {}) };
  });
}

export function scriptRequiredErrors(draft: Pick<ScriptEditorDraft, 'title' | 'synopsis' | 'cover' | 'scenes'>) {
  const errors: Partial<Record<'title' | 'synopsis' | 'cover' | 'scenes', string>> = {};
  if (!draft.title.trim()) errors.title = '請填寫劇本標題。';
  if (!draft.synopsis.trim()) errors.synopsis = '請填寫劇本簡介。';
  if (!draft.cover.trim()) errors.cover = '請上傳封面圖片。';
  const roots = draft.scenes.filter(scene => !scene.parentId);
  if (!roots.length) errors.scenes = '請至少新增一個場景，並上傳場景圖片。';
  else if (!roots.some(scene => scene.image?.trim())) errors.scenes = '請至少為一個場景上傳圖片；調查處圖片不算場景圖片。';
  return errors;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEntry(value: unknown): value is ScriptEntry {
  return isObject(value) && typeof value.id === 'string' && typeof value.name === 'string' &&
    typeof value.notes === 'string';
}

function parseDraft(value: unknown): ScriptEditorDraft {
  if (!isObject(value)) throw new Error('劇本資料格式不正確，請保留原資料並聯絡開發人員。');
  const empty = createScriptDraft();
  const draft = { ...empty, ...value };
  const stringFields = ['title', 'rule', 'tags', 'category', 'synopsis', 'durationMin',
    'durationMax', 'playerMin', 'playerMax', 'cover'] as const;
  const entryFields = ['chapters', 'scenes', 'npcs', 'assets'] as const;
  if (stringFields.some((key) => typeof draft[key] !== 'string') ||
    !entryFields.every((key) =>
      Array.isArray(draft[key]) && draft[key].every(isEntry))) {
    throw new Error('劇本資料格式不正確，請保留原資料並聯絡開發人員。');
  }
  if (!draft.assets.every((asset: ScriptAsset) =>
    (asset.image === undefined || typeof asset.image === 'string') &&
    (asset.kind === undefined || ['背景', '立繪', '道具'].includes(asset.kind)))) {
    throw new Error('劇本素材資料格式不正確。');
  }
  if (![...draft.scenes, ...draft.npcs].every((entry) =>
    entry.image === undefined || typeof entry.image === 'string')) {
    throw new Error('場景或 NPC 圖片資料格式不正確。');
  }
  if (draft.scenes.some((scene) => scene.actions !== undefined &&
    (!Array.isArray(scene.actions) || !scene.actions.every((item: unknown) =>
      isObject(item) && typeof item.id === 'string' && typeof item.action === 'string' &&
      typeof item.content === 'string')))) {
    throw new Error('PL 行動及對應內容的資料格式不正確。');
  }
  const scenes = [...draft.scenes];
  const npcs = [...draft.npcs];
  if (value.assetMigrationVersion !== 1) {
    // 使用固定來源 ID，讀取舊資料時不重複匯入。
    for (const asset of draft.assets) {
      if (asset.kind === '背景' && !scenes.some((scene) => scene.id === `asset-scene-${asset.id}`)) {
        scenes.push({ id: `asset-scene-${asset.id}`, name: asset.name, notes: asset.notes, image: asset.image });
      }
      if (asset.kind === '立繪' && !npcs.some((npc) => npc.id === `asset-npc-${asset.id}`)) {
        npcs.push({ id: `asset-npc-${asset.id}`, name: asset.name, notes: asset.notes, image: asset.image });
      }
      if (!asset.kind || asset.kind === '道具') {
        if (!scenes.some((scene) => scene.id === 'asset-imported-props')) {
          scenes.push({ id: 'asset-imported-props', name: '舊道具資料', notes: '從舊版素材管理轉入的道具與調查細節。' });
        }
        if (!scenes.some((scene) => scene.id === `asset-prop-${asset.id}`)) {
          scenes.push({ id: `asset-prop-${asset.id}`, parentId: 'asset-imported-props',
            name: asset.name, notes: asset.notes, image: asset.image });
        }
      }
    }
  }
  if (scenes.some((scene) => scene.parentId !== undefined && scene.parentId !== null &&
    (typeof scene.parentId !== 'string' || scene.parentId === scene.id ||
      !scenes.some((parent) => parent.id === scene.parentId && !parent.parentId)))) {
    throw new Error('場景階層資料不正確，僅支援場景與調查處兩層。');
  }
  return {
    ...draft,
    scenes: assignSceneChapters(draft.chapters.length ? draft.chapters : empty.chapters, scenes), npcs, assetMigrationVersion: 1,
    chapters: draft.chapters.length ? draft.chapters.map((chapter: ScriptEntry, index: number) =>
      chapter.name === `第 ${index + 1} 章` && index < 9
        ? { ...chapter, name: `第${'一二三四五六七八九'[index]}章` } : chapter) : empty.chapters,
  } as ScriptEditorDraft;
}

export function removeScriptScene(scenes: ScriptScene[], id: string): ScriptScene[] {
  const removed = new Set([id]);
  for (let index = 0; index < scenes.length; index += 1) {
    let changed = false;
    for (const scene of scenes) {
      if (scene.parentId && removed.has(scene.parentId) && !removed.has(scene.id)) {
        removed.add(scene.id);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return scenes.filter((scene) => !removed.has(scene.id));
}

function readSavedScripts(): SavedScript[] {
  const raw: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
  if (!Array.isArray(raw)) throw new Error('劇本庫資料格式不正確，暫停儲存以保護原資料。');
  const records = raw.map((record: unknown): SavedScript => {
    if (!isObject(record) || typeof record.id !== 'string' || typeof record.updatedAt !== 'string' ||
      !['draft', 'published', 'in-progress', 'completed'].includes(String(record.status))) {
      throw new Error('劇本庫資料格式不正確，暫停儲存以保護原資料。');
    }
    return { id: record.id, draft: parseDraft(record.draft),
      status: record.status as ScriptLibraryStatus, updatedAt: record.updatedAt,
      createdAt: typeof record.createdAt === 'string' ? record.createdAt : record.updatedAt,
      isDeleted: record.isDeleted === true };
  });
  for (const legacy of legacyKeys) {
    if (records.some((record) => record.id === legacy.id)) continue;
    const text = localStorage.getItem(legacy.key);
    if (!text) continue;
    // 舊草稿仍留在原本的 key；只有按儲存才轉成新版紀錄。
    try {
      const oldDraft: unknown = JSON.parse(text);
      const savedAt = isObject(oldDraft) && typeof oldDraft.updatedAt === 'string'
        ? oldDraft.updatedAt : '';
      records.push({ id: legacy.id, draft: parseDraft(oldDraft),
        status: legacy.status, updatedAt: savedAt, createdAt: savedAt });
    } catch {
      // 無法辨識的舊資料不刪除，也不阻擋其他劇本讀取。
    }
  }
  return records;
}

function sampleDraft(sample: (typeof scriptSamples)[number]): ScriptEditorDraft {
  const [playerMin, playerMax] = sample.players.split(/[–-]/);
  return { ...createScriptDraft(), title: sample.title, rule: sample.rule,
    tags: sample.tags.join('，'), playerMin, playerMax,
    cover: `/script-covers/${sample.cover}.webp`,
    scenes: Array.from({ length: sample.scenes }, (_, index) => ({
      id: `${sample.cover}-scene-${index + 1}`, name: `場景 ${index + 1}`, notes: '',
    })),
  };
}

export function getScriptDraft(id: string): ScriptEditorDraft | null {
  const saved = readSavedScripts().find((record) => record.id === id);
  if (saved?.isDeleted) return null;
  if (saved) return saved.draft;
  const sample = scriptSamples.find((item) => item.cover === id);
  return sample ? sampleDraft(sample) : null;
}

export function getScriptCards() {
  const records = readSavedScripts();
  const deletedIds = new Set(records.filter((record) => record.isDeleted).map((record) => record.id));
  const cards = scriptSamples.filter((sample) => !deletedIds.has(sample.cover)).map((sample) => ({
    ...sample, id: sample.cover, coverUrl: `/script-covers/${sample.cover}.webp`,
    updatedAt: '', createdAt: '', savedOrder: -1,
  }));
  for (const [savedOrder, record] of records.entries()) {
    if (record.isDeleted) continue;
    const draft = record.draft;
    const card = {
      id: record.id, cover: record.id, coverUrl: draft.cover,
      title: draft.title || '未命名劇本', rule: draft.rule,
      players: `${draft.playerMin}–${draft.playerMax}`,
      scenes: draft.scenes.filter((scene) => !scene.parentId).length,
      tags: draft.tags.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean),
      status: record.status,
      updatedAt: record.updatedAt,
      createdAt: record.createdAt,
      savedOrder,
    };
    const index = cards.findIndex((item) => item.id === record.id);
    if (index < 0) cards.push(card);
    else cards[index] = card;
  }
  // 新建／更新的劇本先出現，劇本庫再按本次載入的收藏快照分組排序。
  return cards.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.savedOrder - a.savedOrder);
}

export function sortScriptCards(
  cards: ReturnType<typeof getScriptCards>,
  sort: ScriptLibrarySort,
  favorites: readonly string[],
) {
  const field = sort === 'created' ? 'createdAt' : 'updatedAt';
  return [...cards].sort((a, b) => {
    const favoriteOrder = Number(favorites.includes(b.id)) - Number(favorites.includes(a.id));
    if (favoriteOrder) return favoriteOrder;
    const timeOrder = (Date.parse(b[field]) || 0) - (Date.parse(a[field]) || 0);
    if (timeOrder) return timeOrder;
    return sort === 'updated' ? b.savedOrder - a.savedOrder : a.id.localeCompare(b.id);
  });
}

export function getScriptTimes(id: string) {
  const saved = readSavedScripts().find((record) => record.id === id && !record.isDeleted);
  return { createdAt: saved?.createdAt ?? '', updatedAt: saved?.updatedAt ?? '' };
}

export function saveScript(
  id: string,
  draft: ScriptEditorDraft,
  publish: boolean,
  times?: { createdAt: string; updatedAt: string },
) {
  const records = readSavedScripts();
  const existing = records.find((record) => record.id === id);
  if (existing?.isDeleted) throw new Error('這份劇本已刪除，請返回劇本庫。');
  const sample = scriptSamples.find((item) => item.cover === id);
  const now = new Date().toISOString();
  const record: SavedScript = {
    id, draft: parseDraft(draft), updatedAt: times?.updatedAt || now,
    createdAt: existing?.createdAt ?? (sample ? '' : times?.createdAt || now),
    status: (() => {
      const current = existing?.status ?? sample?.status ?? 'draft';
      // Publishing does not start or finish a game; saving preserves its current state.
      return publish && current === 'draft' ? 'published' : current;
    })(),
  };
  const updated = records.filter((item) => item.id !== id);
  updated.push(record);
  // 單次寫入；容量不足時拋錯，保留上一版且不清除頁面的未儲存狀態。
  localStorage.setItem(storageKey, JSON.stringify(updated));
}

export function deleteScript(id: string) {
  const records = readSavedScripts();
  const existing = records.find((record) => record.id === id);
  if (!existing && !scriptSamples.some((sample) => sample.cover === id)) return;
  // 移除內容，僅保存空白刪除標記，避免範例或舊版草稿再次出現在劇本庫。
  const deleted: SavedScript = {
    id, draft: createScriptDraft(), status: 'draft', isDeleted: true,
    createdAt: existing?.createdAt ?? '', updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(storageKey, JSON.stringify([
    ...records.filter((record) => record.id !== id), deleted,
  ]));
}

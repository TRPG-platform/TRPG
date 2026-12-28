import type { ImagePosition } from '@takoyaki/shared';

// Database-independent rules; HTTP/authentication adapters are not wired yet.
const statuses = ['draft', 'published', 'in-progress', 'completed'] as const;
const labels: Record<string, string> = { chapters: '章節', scenes: '場景', npcs: 'NPC ', actions: '行動' };

/** Saving/publishing cannot start or finish a game. */
export function resolveScriptStatus(current: unknown, publish: unknown) {
  if (publish !== undefined && typeof publish !== 'boolean') {
    throw new Error('發布設定格式不正確。');
  }
  if (current !== undefined && !statuses.some((status) => status === current)) {
    throw new Error('劇本狀態資料有誤，請聯絡管理員。');
  }
  const status = current ?? 'draft';
  return publish === true && status === 'draft' ? 'published' : status;
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 圖片的顯示位置（0–100 的 x、y）；格式不對時回傳 null */
export function readImagePosition(value: unknown): ImagePosition | null {
  if (!object(value)) return null;
  const { x, y } = value;
  const isPercent = (part: unknown): part is number => typeof part === 'number' && part >= 0 && part <= 100;
  return isPercent(x) && isPercent(y) ? { x, y } : null;
}

function entries(value: unknown, path: string): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error(`${labels[path]}資料格式不正確。`);
  const ids = new Set<string>();
  return value.map((entry: unknown) => {
    if (!object(entry) || typeof entry.id !== 'string' || !entry.id.trim()) {
      throw new Error(`${labels[path]}缺少編號，請重新整理後再試。`);
    }
    if (ids.has(entry.id)) throw new Error(`${labels[path]}編號重複，請重新整理後再試。`);
    ids.add(entry.id);
    return entry;
  });
}

function text(entry: Record<string, unknown>, fields: string[], path: string) {
  for (const field of fields) {
    if (typeof entry[field] !== 'string') throw new Error(`${labels[path]}的內容須為文字。`);
  }
}

/** Validate complete editor content without mutating it or choosing a DB schema. */
export function validateScriptContent(value: unknown): void {
  if (!object(value)) throw new Error('劇本內容格式不正確。');
  const chapters = entries(value.chapters, 'chapters');
  const scenes = entries(value.scenes, 'scenes');
  const npcs = entries(value.npcs, 'npcs');
  for (const [path, list] of [['chapters', chapters], ['scenes', scenes], ['npcs', npcs]] as const) {
    for (const entry of list) text(entry, ['name', 'notes'], path);
  }
  for (const npc of npcs) {
    if (npc.imagePosition !== undefined && !readImagePosition(npc.imagePosition)) {
      throw new Error('NPC 圖片的顯示位置不正確，請重新調整。');
    }
  }
  const chapterIds = new Set(chapters.map(chapter => chapter.id));
  const sceneById = new Map(scenes.map((scene) => [scene.id, scene]));
  for (const scene of scenes) {
    if (scene.chapterId !== undefined && (typeof scene.chapterId !== 'string' || !chapterIds.has(scene.chapterId))) {
      throw new Error('場景所屬的章節不存在。');
    }
    if (scene.parentId !== undefined && scene.parentId !== null) {
      const parent = sceneById.get(scene.parentId);
      if (typeof scene.parentId !== 'string' || scene.parentId === scene.id ||
        !parent || (parent.parentId !== undefined && parent.parentId !== null)) {
        throw new Error('調查處須放在場景底下。');
      }
    }
    if (scene.parentId) {
      const parent = sceneById.get(scene.parentId as string)!;
      const parentChapter = parent.chapterId ?? chapters[0]?.id;
      const childChapter = scene.chapterId ?? parentChapter;
      if (childChapter !== parentChapter) throw new Error('調查處須和所屬場景在同一個章節。');
    }
    if (scene.actions !== undefined) {
      for (const action of entries(scene.actions, 'actions')) {
        text(action, ['action', 'content'], 'actions');
      }
    }
  }
}

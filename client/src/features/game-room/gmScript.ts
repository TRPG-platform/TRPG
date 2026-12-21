import type { ScriptApiDetail, ScriptContent } from '@takoyaki/shared';

// GM 劇本分頁：把劇本各章的 notes（Markdown）拆成目錄和一段一段的閱讀內容。
// 只在 GM 自己的畫面用，玩家拿不到劇本內容（後端 GET /api/v1/scripts/:id 也只給劇本作者）。

export type ScriptBlock =
  | { type: 'p' | 'li'; label: string; text: string }
  | { type: 'quote'; text: string }
  | { type: 'table'; head: string[]; rows: string[][] };

export interface ScriptUnit {
  id: string;
  /** intro 開場、scene 場景、end 章節最後、extra 整本共用（故事真相、結局、敵人數值…）、npc */
  kind: 'intro' | 'scene' | 'end' | 'extra' | 'npc';
  title: string;
  /** 屬於第幾章；null = 整本共用 */
  chapter: number | null;
  blocks: ScriptBlock[];
  /** kind = scene：對應房間背景的場景名稱 */
  sceneName?: string;
  npcs?: string;
  desc?: string;
  npcList?: { name: string; note: string }[];
}

export type ScriptTocEntry = { unit: string } | { chapter: number; label: string; units: string[] };

export interface ScriptBook {
  title: string;
  units: Record<string, ScriptUnit>;
  toc: ScriptTocEntry[];
}

const plain = (text: string) => text.replace(/\*\*/g, '');

function splitLabel(text: string) {
  const match = text.match(/^\*\*(.+?)\*\*[：:]?\s*(.*)$/);
  return match ? { label: match[1], text: plain(match[2]) } : { label: '', text: plain(text) };
}

/** 劇本 notes 只用到這幾種 Markdown：### 標題、> 朗讀、- 項目、1. 編號、表格、一般段落 */
export function parseNotes(markdown: string) {
  const blocks: (ScriptBlock | { type: 'h'; text: string })[] = [];
  let table: Extract<ScriptBlock, { type: 'table' }> | null = null;
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('|')) {
      const cells = line.replace(/^\||\|$/g, '').split('|').map((cell) => plain(cell.trim()));
      if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
      if (table) table.rows.push(cells);
      else { table = { type: 'table', head: cells, rows: [] }; blocks.push(table); }
      continue;
    }
    table = null;
    if (!line) continue;
    if (line.startsWith('### ')) blocks.push({ type: 'h', text: plain(line.slice(4)) });
    else if (line.startsWith('> ')) blocks.push({ type: 'quote', text: plain(line.slice(2)) });
    else if (line.startsWith('- ')) blocks.push({ type: 'li', ...splitLabel(line.slice(2)) });
    else if (/^\d+\. /.test(line)) blocks.push({ type: 'li', label: '', text: plain(line) });
    else blocks.push({ type: 'p', ...splitLabel(line) });
  }
  return blocks;
}

export function buildScriptBook(title: string, content: ScriptContent): ScriptBook {
  const sceneDesc = new Map(content.scenes.filter((scene) => !scene.parentId)
    .map((scene) => [scene.name, scene.notes.split('探索位置')[0].trim()]));
  const units: ScriptUnit[] = [];
  const shared: ScriptUnit[] = [];
  const chapters = content.chapters.map((chapter) => ({ label: chapter.name, units: [] as string[] }));
  const add = (unit: Omit<ScriptUnit, 'id' | 'blocks'>) => {
    const created: ScriptUnit = { ...unit, id: `u${units.length}`, blocks: [] };
    units.push(created);
    if (created.chapter === null) shared.push(created);
    else chapters[created.chapter].units.push(created.id);
    return created;
  };
  content.chapters.forEach((chapter, index) => {
    let current: ScriptUnit | null = null;
    for (const block of parseNotes(chapter.notes)) {
      if (block.type === 'h') {
        current = add({ kind: 'extra', title: block.text.replace(/（.*$/, ''), chapter: null });
        continue;
      }
      if (block.type === 'quote' && !(current?.kind === 'intro' && current.chapter === index)) {
        current = add({ kind: 'intro', title: '開場', chapter: index });
      }
      if (block.type === 'p' && block.label === '場景') {
        const match = block.text.match(/^(.+?)（NPC：(.+)）/);
        const name = match ? match[1] : block.text;
        current = add({ kind: 'scene', title: name, chapter: index, sceneName: name, npcs: match?.[2] ?? '', desc: sceneDesc.get(name) ?? '' });
        continue;
      }
      if (block.type === 'p' && block.label === '章節最後') current = add({ kind: 'end', title: '章節最後', chapter: index });
      current ??= add({ kind: 'intro', title: '開場', chapter: index });
      current.blocks.push(block);
    }
  });
  const npc: ScriptUnit = { id: 'npc', kind: 'npc', title: `NPC（${content.npcs.length}）`, chapter: null, blocks: [],
    npcList: content.npcs.map((item) => ({ name: item.name, note: item.notes })) };
  units.push(npc);
  const isTruth = (unit: ScriptUnit) => unit.title.startsWith('故事真相');
  return {
    title,
    units: Object.fromEntries(units.map((unit) => [unit.id, unit])),
    toc: [
      ...shared.filter(isTruth).map((unit) => ({ unit: unit.id })),
      ...chapters.map((chapter, index) => ({ chapter: index, ...chapter })),
      ...shared.filter((unit) => !isTruth(unit)).map((unit) => ({ unit: unit.id })),
      { unit: npc.id },
    ],
  };
}

/** 找房間目前場景在劇本裡的那一段 */
export function findSceneUnit(book: ScriptBook, sceneName: string | null) {
  if (!sceneName) return undefined;
  return Object.values(book.units).find((unit) => unit.kind === 'scene' && unit.sceneName === sceneName);
}

export async function loadScriptBook(scriptId: string, signal?: AbortSignal): Promise<ScriptBook> {
  const response = await fetch(`/api/v1/scripts/${encodeURIComponent(scriptId)}`, { signal });
  if (!response.ok) throw new Error(response.status === 404 ? '讀不到劇本內容（只有劇本作者看得到）。' : '讀取劇本失敗。');
  const item = await response.json() as ScriptApiDetail;
  if (!item.content) throw new Error('這個劇本沒有內容。');
  return buildScriptBook(item.title, item.content);
}

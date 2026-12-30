import type { ScriptApiDetail, ScriptContent, ScriptSceneContent } from '@takoyaki/shared';

// GM 劇本分頁：把劇本各章的 notes（Markdown）拆成目錄和一段一段的閱讀內容。
// 只在 GM 自己的畫面用，玩家拿不到劇本內容（後端 GET /api/v1/scripts/:id 也只給劇本作者）。

export type ScriptBlock =
  | { type: 'p' | 'li'; label: string; text: string }
  | { type: 'quote'; text: string }
  | { type: 'heading'; text: string }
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

/** 去掉「① 」這種編號再比對名稱 */
const plainName = (name: string) => name.replace(/^[①-⑳]\s*/, '').trim();

/** 場景設定寫的內容：場景敘述、PL 行動、各調查處。章節文字的表格或粗體已經寫到的調查處和行動不重複列 */
function sceneBlocks(scene: ScriptSceneContent, children: ScriptSceneContent[], unit: ScriptUnit, isInText: boolean): ScriptBlock[] {
  const written = new Set(unit.blocks.flatMap((block) => block.type === 'table' ? block.rows.flat().map(plainName)
    : 'label' in block && block.label ? [plainName(block.label)] : []));
  const notes = (markdown: string) => parseNotes(markdown).map((block): ScriptBlock => block.type === 'h' ? { type: 'heading', text: block.text } : block);
  const actions = (item: ScriptSceneContent) => (item.actions ?? [])
    .filter(({ action, content }) => (action.trim() || content.trim()) && !written.has(plainName(action)))
    .map(({ action, content }): ScriptBlock => ({ type: 'li', label: action.trim(), text: content.trim() }));
  const own = actions(scene);
  return [
    ...(isInText ? [] : notes(scene.notes)),
    ...(own.length ? [{ type: 'heading' as const, text: '玩家可能的行動' }, ...own] : []),
    ...children.filter((child) => !written.has(plainName(child.name))).flatMap((child): ScriptBlock[] => [
      { type: 'heading', text: `調查處：${child.name.trim() || '未命名調查處'}` }, ...notes(child.notes), ...actions(child),
    ]),
  ];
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
  // 場景設定裡的場景：章節文字用 **場景** 寫過的，補進那一段；沒寫過的，自動加到所屬章節（在「章節最後」前面）
  const merged = new Set<ScriptUnit>();
  for (const scene of content.scenes.filter((item) => !item.parentId)) {
    const chapter = Math.max(0, content.chapters.findIndex((item) => item.id === scene.chapterId));
    const name = scene.name.trim();
    const same = units.filter((unit) => unit.kind === 'scene' && name && unit.title === name);
    const found = same.find((unit) => unit.chapter === chapter && !merged.has(unit)) ?? same.find((unit) => !merged.has(unit));
    if (!found && !chapters[chapter]) continue;
    const unit = found ?? add({ kind: 'scene', title: name || '未命名場景', chapter });
    if (!found) {
      const ids = chapters[chapter].units;
      const end = ids.findIndex((id) => units.find((item) => item.id === id)?.kind === 'end');
      if (end >= 0) ids.splice(end, 0, ids.pop() as string);
    }
    merged.add(unit);
    // 房間背景用的是場景設定的名稱，照它比對才對得到目前場景
    if (scene.name) unit.sceneName = scene.name;
    unit.blocks.push(...sceneBlocks(scene, content.scenes.filter((item) => item.parentId === scene.id), unit, !!found));
  }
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

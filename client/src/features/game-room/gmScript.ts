import type { ScriptApiDetail, ScriptContent, ScriptSceneContent } from '@takoyaki/shared';

// GM 劇本分頁：把劇本文本（各章的 notes，Markdown）和場景設定拆成目錄和一段一段的閱讀內容。
// 只在 GM 自己的畫面用，玩家拿不到劇本內容（後端 GET /api/v1/scripts/:id 也只給劇本作者）。

export type ScriptBlock =
  | { type: 'p' | 'li'; label: string; text: string }
  | { type: 'quote'; text: string }
  | { type: 'heading'; text: string }
  /** 玩家可能的行動，以及對應的內容 */
  | { type: 'action'; label: string; text: string }
  | { type: 'table'; head: string[]; rows: string[][] };

export interface ScriptUnit {
  id: string;
  /** story 本章劇情（劇本文本）、scene 場景、spot 調查處、end 章節最後、npc */
  kind: 'story' | 'scene' | 'spot' | 'end' | 'npc';
  title: string;
  /** 屬於第幾章；null = 整本共用（NPC） */
  chapter: number | null;
  blocks: ScriptBlock[];
  /** kind = scene：對應房間背景的場景名稱 */
  sceneName?: string;
  npcs?: string;
  /** kind = spot：所屬場景的 unit id */
  parent?: string;
}

/** 一章的目錄；裡面都是 unit id */
export interface ScriptChapter {
  label: string;
  story: string | null;
  scenes: { unit: string; spots: string[] }[];
  ends: string[];
}

export interface ScriptBook {
  title: string;
  units: Record<string, ScriptUnit>;
  chapters: ScriptChapter[];
  npcs: string[];
}

const plain = (text: string) => text.replace(/\*\*/g, '');

function splitLabel(text: string) {
  const match = text.match(/^\*\*(.+?)\*\*[：:]?\s*(.*)$/);
  return match ? { label: match[1], text: plain(match[2]) } : { label: '', text: plain(text) };
}

/**
 * 劇本 notes 只用到這幾種 Markdown：# 標題、單獨一行的粗體（小標題）、> 朗讀、- 項目、1. 編號、表格、一般段落。
 * h 是 # 標題：畫面上和 heading 一樣是小標題，但場景的文字遇到它就結束，後面回到「本章劇情」。
 */
export function parseNotes(markdown: string) {
  const blocks: (ScriptBlock | { type: 'h'; text: string })[] = [];
  let table: Extract<ScriptBlock, { type: 'table' }> | null = null;
  // 連續的一般文字算同一段，保留換行
  let paragraph: { text: string } | null = null;
  // 這裡只顯示文字，圖片語法 ![說明](網址) 直接略過
  for (const raw of markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, '').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('|')) {
      paragraph = null;
      const cells = line.replace(/^\||\|$/g, '').split('|').map((cell) => plain(cell.trim()));
      if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
      if (table) table.rows.push(cells);
      else { table = { type: 'table', head: cells, rows: [] }; blocks.push(table); }
      continue;
    }
    table = null;
    const title = line.match(/^#{1,6}\s+(.+)$/);
    const boldTitle = line.match(/^\*\*([^*]+)\*\*[：:]?$/);
    if (line && !title && !boldTitle && !/^(> |- |\d+\. )/.test(line)) {
      const block = { type: 'p' as const, ...splitLabel(line) };
      if (paragraph && !block.label) paragraph.text += `\n${block.text}`;
      else { blocks.push(block); paragraph = block.label ? null : block; }
      continue;
    }
    paragraph = null;
    if (!line) continue;
    if (title) blocks.push({ type: 'h', text: plain(title[1]) });
    else if (boldTitle) blocks.push({ type: 'heading', text: boldTitle[1] });
    else if (line.startsWith('> ')) blocks.push({ type: 'quote', text: plain(line.slice(2)) });
    else if (line.startsWith('- ')) blocks.push({ type: 'li', ...splitLabel(line.slice(2)) });
    else blocks.push({ type: 'li', label: '', text: plain(line) });
  }
  return blocks;
}

const notesBlocks = (markdown: string) => parseNotes(markdown)
  .map((block): ScriptBlock => block.type === 'h' ? { type: 'heading', text: block.text } : block);

/** 去掉「① 」這種編號再比對名稱 */
const plainName = (name: string) => name.replace(/^[①-⑳]\s*/, '').trim();

/** PL 行動；劇本文本的表格或粗體已經寫到的（written）不重複列 */
function actionBlocks(scene: ScriptSceneContent, written = new Set<string>()): ScriptBlock[] {
  const actions = (scene.actions ?? [])
    .filter(({ action, content }) => (action.trim() || content.trim()) && !written.has(plainName(action)))
    .map(({ action, content }): ScriptBlock => ({ type: 'action', label: action.trim(), text: content.trim() }));
  return actions.length ? [{ type: 'heading', text: '玩家可能的行動' }, ...actions] : [];
}

export function buildScriptBook(title: string, content: ScriptContent): ScriptBook {
  const units: Record<string, ScriptUnit> = {};
  const add = (unit: Omit<ScriptUnit, 'id' | 'blocks'>, blocks: ScriptBlock[] = []) => {
    const created: ScriptUnit = { ...unit, id: `u${Object.keys(units).length}`, blocks };
    units[created.id] = created;
    return created;
  };
  // 場景設定裡還沒對到劇本文本的場景名稱
  const unmatched = content.scenes.filter((scene) => !scene.parentId).map((scene) => scene.name.trim());
  const chapters = content.chapters.map((item, chapter): ScriptChapter => {
    const entry: ScriptChapter = { label: item.name, story: null, scenes: [], ends: [] };
    const story = () => {
      const unit = entry.story ? units[entry.story] : add({ kind: 'story', title: '本章劇情', chapter });
      entry.story = unit.id;
      return unit;
    };
    let current: ScriptUnit | null = null;
    for (const block of parseNotes(item.notes)) {
      if (block.type === 'h') {
        current = story();
        current.blocks.push({ type: 'heading', text: block.text });
        continue;
      }
      if (block.type === 'p' && block.label === '場景') {
        const match = block.text.match(/^(.+?)（NPC：(.+)）/);
        const name = (match ? match[1] : block.text).trim();
        const npcs = match?.[2] ?? '';
        const index = name ? unmatched.indexOf(name) : -1;
        const written = entry.scenes.find(({ unit }) => units[unit].title === name);
        if (index >= 0) {
          unmatched.splice(index, 1);
          current = add({ kind: 'scene', title: name, chapter, sceneName: name, npcs });
          entry.scenes.push({ unit: current.id, spots: [] });
        } else if (written) {
          current = units[written.unit];
        } else {
          // 場景設定沒有這個場景：沒有圖片也不能切換，不列進場景，文字留在本章劇情
          current = story();
          current.blocks.push({ type: 'heading', text: `場景：${name}` });
          if (npcs) current.blocks.push({ type: 'p', label: 'NPC', text: npcs });
        }
        continue;
      }
      const isEndTitle = block.type === 'heading' && block.text === '章節最後';
      if (isEndTitle || (block.type === 'p' && block.label === '章節最後')) {
        current = add({ kind: 'end', title: '章節最後', chapter });
        entry.ends.push(current.id);
        if (isEndTitle) continue;
      }
      current ??= story();
      current.blocks.push(block);
    }
    return entry;
  });
  // 場景設定裡的場景：劇本文本用 **場景** 寫過的，合進那一段；沒寫過的，自動加到所屬章節
  const merged: string[] = [];
  for (const scene of content.scenes.filter((item) => !item.parentId)) {
    const chapter = Math.max(0, content.chapters.findIndex((item) => item.id === scene.chapterId));
    if (!chapters[chapter]) continue;
    const name = scene.name.trim();
    const same = chapters.flatMap((item) => item.scenes)
      .filter(({ unit }) => name && units[unit].title === name && !merged.includes(unit));
    let entry = same.find(({ unit }) => units[unit].chapter === chapter) ?? same[0];
    if (entry) {
      const unit = units[entry.unit];
      const written = new Set(unit.blocks.flatMap((block) => block.type === 'table' ? block.rows.flat().map(plainName)
        : 'label' in block && block.label ? [plainName(block.label)] : []));
      // 場景敘述在前；「探索位置」之後的清單，劇本文本的表格已經有了
      unit.blocks.unshift(...notesBlocks(scene.notes.split('探索位置')[0]), ...actionBlocks(scene, written));
    } else {
      entry = { unit: add({ kind: 'scene', title: name || '未命名場景', chapter }, [...notesBlocks(scene.notes), ...actionBlocks(scene)]).id, spots: [] };
      chapters[chapter].scenes.push(entry);
    }
    const parent = units[entry.unit];
    merged.push(parent.id);
    // 房間背景用的是場景設定的名稱，照它比對才對得到目前場景
    if (scene.name) parent.sceneName = scene.name;
    entry.spots = content.scenes.filter((item) => item.parentId === scene.id).map((spot) => add(
      { kind: 'spot', title: spot.name.trim() || '未命名調查處', chapter: parent.chapter, parent: parent.id },
      [...notesBlocks(spot.notes), ...actionBlocks(spot)],
    ).id);
  }
  // 目錄照場景設定的順序
  for (const chapter of chapters) chapter.scenes.sort((left, right) => merged.indexOf(left.unit) - merged.indexOf(right.unit));
  const npcs = content.npcs.map((npc) => add(
    { kind: 'npc', title: npc.name.trim() || '未命名 NPC', chapter: null }, notesBlocks(npc.notes),
  ).id);
  return { title, units, chapters, npcs };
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

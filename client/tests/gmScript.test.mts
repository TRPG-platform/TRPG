import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScriptBook, findSceneUnit, parseNotes } from '../src/features/game-room/gmScript';

// 測試自己帶一小本範例劇本（格式跟末班地下鐵一樣），不靠其他分支的 fixture 檔
const sample = {
  chapters: [
    { id: 'c1', name: '第一章　終點是零', notes: [
      '### 故事真相（GM 限定）',
      '月台的時鐘停在 0:00。',
      '> 車廂的燈閃了兩下。',
      '**場景**：零號月台（NPC：站長）',
      '- **檢定**：偵查',
      '**章節最後**：大家上車。',
    ].join('\n') },
    { id: 'c2', name: '第二章　請補票', notes: [
      '> 剪票口亮起紅燈。',
      '**場景**：失物招領處（NPC：洪阿姨、安安）',
      '| 位置 | 檢定 |',
      '| --- | --- |',
      '| ① 路線圖 | 領航 |',
    ].join('\n') },
  ],
  scenes: [
    { id: 's1', name: '零號月台', notes: '很乾淨的月台。\n探索位置\n① 長椅' },
    { id: 's2', name: '失物招領處', notes: '架子高到看不見頂。' },
    { id: 's2a', name: '舊皮箱', parentId: 's2', notes: '子場景不算在目錄裡' },
  ],
  npcs: [
    { id: 'n1', name: '站長', notes: '笑咪咪' },
    { id: 'n2', name: '洪阿姨', notes: '很會找東西' },
  ],
};
const book = buildScriptBook('範例劇本', sample);

test('GM 劇本分頁：notes 拆成朗讀、項目、表格', () => {
  const blocks = parseNotes('> 朗讀**這段**\n- **檢定**：偵查\n\n| 位置 | 檢定 |\n| --- | --- |\n| ① 路線圖 | 領航 |');
  assert.deepEqual(blocks, [
    { type: 'quote', text: '朗讀這段' },
    { type: 'li', label: '檢定', text: '偵查' },
    { type: 'table', head: ['位置', '檢定'], rows: [['① 路線圖', '領航']] },
  ]);
});

test('GM 劇本分頁：每章都有目錄、場景對得到房間背景名稱', () => {
  const chapters = book.toc.filter((entry) => 'chapter' in entry);
  assert.equal(chapters.length, sample.chapters.length);
  for (const scene of sample.scenes.filter((item) => !item.parentId)) {
    assert.ok(findSceneUnit(book, scene.name), `找不到場景「${scene.name}」`);
  }
  assert.equal(findSceneUnit(book, '舊皮箱'), undefined);
  assert.equal(findSceneUnit(book, null), undefined);
  assert.equal(findSceneUnit(book, '失物招領處')?.npcs, '洪阿姨、安安');
  assert.equal(findSceneUnit(book, '零號月台')?.desc, '很乾淨的月台。');
  const first = book.toc[0];
  assert.ok('unit' in first && book.units[first.unit].title.startsWith('故事真相'));
  assert.equal(book.units.npc.npcList?.length, sample.npcs.length);
  assert.ok(Object.values(book.units).some((unit) => unit.kind === 'end'));
  assert.ok(Object.values(book.units).some((unit) => unit.blocks.some((block) => block.type === 'quote')));
});

const sceneTitles = (result: ReturnType<typeof buildScriptBook>, chapter: number) => {
  const entry = result.toc.find((item) => 'chapter' in item && item.chapter === chapter);
  return entry && 'units' in entry ? entry.units.map((id) => result.units[id].title) : [];
};

test('GM 劇本分頁：章節文字沒有寫 **場景**，也會自動列出場景設定裡的場景', () => {
  const result = buildScriptBook('新手劇本', {
    chapters: [
      { id: 'c1', name: '第一章', notes: '大家在剪票大廳醒來。' },
      { id: 'c2', name: '第二章', notes: '**章節最後**：天亮了。' },
    ],
    scenes: [
      { id: 's2', name: '月台', chapterId: 'c2', notes: '' },
      { id: 's1', name: '剪票大廳', chapterId: 'c1', notes: '時鐘停在 23:58。\n> 廣播響了。',
        actions: [{ id: 'a1', action: '檢查時鐘', content: '背面刻著日期。' }] },
      { id: 's1a', name: '售票窗口', chapterId: 'c1', parentId: 's1', notes: '玻璃後面沒有人。',
        actions: [{ id: 'a2', action: '敲玻璃', content: '有人回敲。' }, { id: 'a3', action: '', content: '' }] },
      { id: 's3', name: '', notes: '還沒取名字' },
    ],
    npcs: [],
  });
  assert.deepEqual(sceneTitles(result, 0), ['開場', '剪票大廳', '未命名場景']);
  assert.deepEqual(sceneTitles(result, 1), ['月台', '章節最後']);
  assert.deepEqual(findSceneUnit(result, '剪票大廳')?.blocks, [
    { type: 'p', label: '', text: '時鐘停在 23:58。' },
    { type: 'quote', text: '廣播響了。' },
    { type: 'heading', text: '玩家可能的行動' },
    { type: 'li', label: '檢查時鐘', text: '背面刻著日期。' },
    { type: 'heading', text: '調查處：售票窗口' },
    { type: 'p', label: '', text: '玻璃後面沒有人。' },
    { type: 'li', label: '敲玻璃', text: '有人回敲。' },
  ]);
  assert.equal(findSceneUnit(result, '售票窗口'), undefined);
});

test('GM 劇本分頁：文字已經寫到的場景和調查處不重複', () => {
  const result = buildScriptBook('範例劇本', {
    ...sample,
    scenes: [
      ...sample.scenes.map((scene) => ({ ...scene, chapterId: 'c1' })),
      { id: 's2b', name: '① 路線圖', parentId: 's2', notes: '檢定：領航' },
    ],
  });
  assert.deepEqual(sceneTitles(result, 0), ['開場', '零號月台', '章節最後']);
  assert.deepEqual(sceneTitles(result, 1), ['開場', '失物招領處']);
  const unit = findSceneUnit(result, '失物招領處');
  assert.equal(unit?.desc, '架子高到看不見頂。');
  assert.deepEqual(unit?.blocks.slice(1), [
    { type: 'heading', text: '調查處：舊皮箱' },
    { type: 'p', label: '', text: '子場景不算在目錄裡' },
  ]);
});

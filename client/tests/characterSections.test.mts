import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import { registerHooks } from 'node:module';
import { renderToStaticMarkup } from 'react-dom/server';

// 元件會匯入 CSS 檔；Node 讀不了，測試時當成空的
registerHooks({
  load: (url, context, nextLoad) => (url.endsWith('.css')
    ? { format: 'module', source: '', shortCircuit: true }
    : nextLoad(url, context)),
});
// 從專案根目錄跑時 tsx 讀不到 client/tsconfig.json 的 JSX 設定，元件會找全域的 React
(globalThis as { React?: typeof React }).React = React;
const { CharacterPanel } = await import('../src/features/game-room/GameRoomPanels');

const items = Array.from({ length: 80 }, (_, index) => `物品 ${index + 1}`);
const html = renderToStaticMarkup(React.createElement(CharacterPanel, {
  character: { name: '陳哲宇', occupation: '記者' },
  stats: {
    hp: '10/10',
    san: '50/99',
    attributes: [['STR', 50]],
    skills: [['偵查', 60], ['聆聽', 50]],
    belongings: { weapons: [], items: items.join('\n'), specialItems: '' },
    background: '很長的背景故事。'.repeat(400),
    notes: '',
  },
}));
const viewButtons = [...html.matchAll(/aria-label="(查看完整[^"]+)"/g)].map((match) => match[1]);

test('技能、持有物、背景、備註的標題都有眼睛按鈕，其他區塊沒有', () => {
  assert.deepEqual(viewButtons, ['查看完整技能', '查看完整持有物', '查看完整背景', '查看完整備註']);
  assert.ok(!html.includes('查看完整屬性'), '屬性不加');
});

test('彈出視窗的標題是區塊名稱；還沒打開時不重複放一份內容', () => {
  const dialogs = [...html.matchAll(/<dialog[\s\S]*?<\/dialog>/g)].map((match) => match[0]);
  assert.equal(dialogs.length, 4);
  assert.match(dialogs[0], /<h2[^>]*>技能（2）<\/h2>/);
  assert.match(dialogs[1], /<h2[^>]*>持有物<\/h2>/);
  for (const dialog of dialogs) assert.ok(!dialog.includes('<li') && !dialog.includes('<dd'), '內容只在打開時放進視窗');
  // 欄裡照樣有全部內容（在框內捲動）
  assert.equal(html.match(/<li>/g)?.length, 80);
});

test('技能、持有物、背景、備註一次只展開一個：一開始只有技能展開，屬性另外算', () => {
  const sections = [...html.matchAll(/<details([^>]*)><summary>([^<]+)<\/summary>/g)]
    .map((match) => [match[2], /\sopen=""/.test(match[1])] as const);
  assert.deepEqual(sections, [['屬性', true], ['技能（2）', true], ['持有物', false], ['背景', false], ['備註', false]]);
});

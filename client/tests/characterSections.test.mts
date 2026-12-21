import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import { registerHooks } from 'node:module';
import { renderToStaticMarkup } from 'react-dom/server';
import { ALL_SKILLS, createBlankRuleData, deriveSheet } from '@takoyaki/shared';

// 元件會匯入 CSS 檔；Node 讀不了，測試時當成空的
registerHooks({
  load: (url, context, nextLoad) =>
    url.endsWith('.css')
      ? { format: 'module', source: '', shortCircuit: true }
      : nextLoad(url, context),
});
// 從專案根目錄跑時 tsx 讀不到 client/tsconfig.json 的 JSX 設定，元件會找全域的 React
(globalThis as { React?: typeof React }).React = React;
const { CharacterPanel, BelongingsList, ExperienceList } =
  await import('../src/features/game-room/GameRoomPanels');
const { characterSkillRows } = await import('../src/features/game-room/characterSkills');

type Stats = Parameters<typeof CharacterPanel>[0]['stats'];
type Weapon = NonNullable<Stats['belongings']>['weapons'][number];

const baseStats: Stats = {
  hp: '10/10',
  san: '50/99',
  attributes: [
    ['STR', 70],
    ['SIZ', 65],
  ],
  skills: [
    ['偵察', 60, 'spot-hidden'],
    ['魅惑', 15, 'charm'],
    ['其他語言（英文）', 41, 'other-language-1'],
    ['神秘技能', 5],
  ],
  belongings: { weapons: [], items: '', specialItems: '' },
  background: '很長的背景故事。'.repeat(400),
};
const renderPanel = (stats: Stats = baseStats) =>
  renderToStaticMarkup(
    React.createElement(CharacterPanel, {
      character: { name: '陳哲宇', occupation: '記者' },
      stats,
    }),
  );
/** 拿掉標籤，只留文字 */
const textOf = (html: string) => html.replace(/<[^>]+>/g, '');

test('技能、持有物、背景、經歷是四個分頁，一開始選技能；屬性固定顯示', () => {
  const html = renderPanel();
  const tabs = [
    ...html.matchAll(/<button[^>]*role="tab"[^>]*aria-selected="(true|false)"[^>]*>([^<]+)</g),
  ].map((match) => [match[2], match[1] === 'true'] as const);
  assert.deepEqual(tabs, [
    ['技能（4）', true],
    ['持有物', false],
    ['背景', false],
    ['經歷', false],
  ]);
  assert.match(html, /<h2>屬性<\/h2>/);
  assert.ok(!html.includes('查看完整'), '不再用眼睛按鈕開彈出視窗');
});

test('技能依規則模組分類，用技能 id 對應；對不到的放「其他」，預設展開', () => {
  const html = renderPanel();
  const groups = [
    ...html.matchAll(
      /<details class="game-room__skill-group" open="">\s*<summary>([^<]+)<\/summary>/g,
    ),
  ].map((match) => match[1]);
  assert.deepEqual(groups, ['社交', '語言', '調查', '其他']);
  assert.match(textOf(html), /其他語言（英文）41/);
});

test('自訂列：有名稱顯示名稱、有加點沒名稱顯示（未填）、兩個都沒有不列出；母語一定列出', () => {
  const data = createBlankRuleData();
  const blank = { occupation: 0, interest: 0, growth: 0, usedThisSession: false };
  data.skills = [
    { id: 'other-language-1', ...blank, customName: '英文' },
    { id: 'special-knowledge-1', ...blank, interest: 20 },
  ];
  const rows = characterSkillRows(data, deriveSheet(data, ''));
  const labels = rows.map(([label]) => label);
  assert.ok(labels.includes('其他語言（英文）'));
  assert.ok(labels.includes('＊特殊學問（未填）'));
  assert.ok(labels.includes('母語'));
  assert.ok(!labels.includes('＊其他語言'), '沒填的其他語言不列出');
  assert.ok(!labels.some((label) => label.startsWith('＊特殊駕駛')), '沒填的特殊駕駛不列出');
  // 非自訂列全部列出，加上這三個自訂列
  const fixedCount = ALL_SKILLS.filter((skill) => !skill.custom).length;
  assert.equal(rows.length, fixedCount + 3);
  // 第三個值是技能 id
  assert.deepEqual(rows.find(([label]) => label === '其他語言（英文）')?.[2], 'other-language-1');
});

test('武器：傷害的 +DB 帶入 STR＋SIZ 查到的傷害加值，並顯示命中；沒有 DB 的傷害不變', () => {
  const weapons: Weapon[] = [
    { name: '鬥毆', damage: '1D3+DB', skill: '鬥毆', levels: [25, 12, 5] },
    { name: '自動手槍', damage: '1D8', skill: '手槍', levels: [40, 20, 8] },
  ];
  const html = renderToStaticMarkup(
    React.createElement(BelongingsList, {
      // STR 70＋SIZ 65＝135 → +1D4
      attributes: [
        ['STR', 70],
        ['SIZ', 65],
      ],
      belongings: {
        weapons,
        items: '懷錶\n  樂譜夾、鋼筆、手帕 \n\n旅館鑰匙 302 號房',
        specialItems: '',
      },
    }),
  );
  const text = textOf(html);
  assert.match(text, /鬥毆 · 傷害 1D3\+DB\(\+1D4\)/);
  assert.match(text, /手槍 · 傷害 1D8命中40/);
  assert.equal(html.match(/<li>/g)?.length, 3, '物品一行一項，跳過空行');
  assert.ok(text.includes('樂譜夾、鋼筆、手帕'));
  assert.ok(!text.includes('特殊物品'), '沒有內容的分類不顯示');
});

test('持有物全空時顯示目前沒有資料', () => {
  const html = renderToStaticMarkup(
    React.createElement(BelongingsList, {
      attributes: [],
      belongings: { weapons: [], items: '', specialItems: '\n' },
    }),
  );
  assert.match(textOf(html), /目前沒有資料/);
});

test('經歷只顯示有填的項目', () => {
  const record = createBlankRuleData().record;
  record.scenariosPlayed = '白雪之下';
  record.phobias = '怕黑';
  const html = renderToStaticMarkup(React.createElement(ExperienceList, { record }));
  const groups = [...html.matchAll(/<summary>([^<]+)<\/summary>/g)].map((match) => match[1]);
  assert.deepEqual(groups, ['跑過劇本', '恐懼與狂熱']);
  const empty = renderToStaticMarkup(
    React.createElement(ExperienceList, { record: createBlankRuleData().record }),
  );
  assert.match(textOf(empty), /目前沒有資料/);
});

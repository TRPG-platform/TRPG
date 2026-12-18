// 團錄 HTML（docs/spectra/changes/session-log-export/specs/session-log-export/spec.md，#226）
// 執行：node --import tsx --test client/tests/sessionLogHtml.test.mts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SessionLog, SessionLogMessage, SessionLogRollResult } from '@takoyaki/shared';
import { buildSessionLogHtml, sessionLogFileName } from '../src/features/game-room/sessionLogHtml';

const TAIPEI = 'Asia/Taipei';
const EVIL = `<script>alert(1)</script>"'&`;
const SAFE = '&lt;script&gt;alert(1)&lt;/script&gt;&quot;&#39;&amp;';

const emptyLog: SessionLog = {
  roomCode: 'ABC123', scriptTitle: '第七位乘客', ruleSystem: 'CoC 7e', exportedAt: '2026-12-16T15:30:00.000Z',
  members: [], entries: [], note: null,
};
const message = (changes: Partial<SessionLogMessage> = {}): SessionLogMessage => ({
  kind: 'message', channel: 'main', speakerName: '林晏', isNpc: false, recipientName: null, body: '你好',
  hasImage: false, isEdited: false, createdAt: '2026-12-16T12:01:00.000Z', ...changes,
});
const check: SessionLogRollResult = {
  expression: '1d100', diceValues: [34], total: 34, skillName: '偵查', target: 65, difficulty: 'hard', bonusDice: 0, resultLabel: '困難成功',
};
const roll = (result: SessionLogRollResult | null, isHidden = false) =>
  ({ kind: 'roll', rollerName: '林晏', isHidden, result, createdAt: '2026-12-16T12:02:00.000Z' }) as const;
const html = (changes: Partial<SessionLog>) => buildSessionLogHtml({ ...emptyLog, ...changes }, TAIPEI);
/** 去掉標籤後的文字，方便比對畫面上看到的內容 */
const text = (source: string) => source.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('Message containing code：所有使用者輸入的文字都跳脫', () => {
  const member = { role: 'pl', displayName: EVIL, characterName: EVIL, occupation: EVIL, hp: null, san: null } as const;
  const result = html({
    scriptTitle: EVIL, ruleSystem: EVIL, note: EVIL, members: [member],
    entries: [
      message({ speakerName: EVIL, body: EVIL }),
      message({ channel: 'whisper', speakerName: EVIL, recipientName: EVIL }),
      { ...roll({ ...check, skillName: EVIL, resultLabel: EVIL, expression: EVIL }), rollerName: EVIL },
      { ...roll(null, true), rollerName: EVIL },
      roll({ ...check, skillName: null, target: null, difficulty: null, resultLabel: null, expression: EVIL }),
    ],
  });
  assert.doesNotMatch(result, /<script/i);
  assert.ok(!result.includes(`"'&`));
  assert.ok(result.split(SAFE).length > 12);
});

test('檔案可以獨立開啟：有 CSP，沒有任何外部資源', () => {
  const result = html({ entries: [message({ body: 'https://example.com/a.png' })] });
  assert.ok(result.startsWith('<!DOCTYPE html>'));
  assert.ok(result.includes(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`));
  assert.doesNotMatch(result, /<(link|img|iframe|a|script)\b|src=|href=|@import|url\(/i);
});

test('開頭有劇本名稱、房號、規則、匯出時間和成員；讀不到劇本名稱時用房號', () => {
  const result = text(html({ members: [
    { role: 'gm', displayName: '主持人', characterName: null, occupation: null, hp: null, san: null },
    { role: 'pl', displayName: '玩家甲', characterName: '林晏', occupation: '記者', hp: { current: 9, max: 12 }, san: { current: 40, max: 60 } },
  ] }));
  for (const part of ['第七位乘客', 'ABC123', 'CoC 7e', '2026-12-16 23:30', '匯出時的數值', '主持人', '林晏', '記者', '9/12', '40/60']) assert.ok(result.includes(part), part);
  assert.match(html({ scriptTitle: null }), /<h1>[^<]*ABC123/);
});

test('Nothing happened yet：沒有紀錄時顯示「還沒有任何紀錄。」', () => {
  assert.ok(html({}).includes('還沒有任何紀錄。'));
  assert.ok(!html({ entries: [message()] }).includes('還沒有任何紀錄。'));
});

test('Roll details：擲骰者、技能、技能值、難度、點數和結果', () => {
  const result = text(html({ entries: [roll(check)] }));
  for (const part of ['林晏', '偵查', '65', '困難', '34', '困難成功']) assert.ok(result.includes(part), part);
  const bonus = text(html({ entries: [roll({ ...check, diceValues: [34, 74], bonusDice: 1 })] }));
  assert.match(bonus, /獎勵骰 1 顆.*34、74/);
  assert.match(text(html({ entries: [roll({ ...check, diceValues: [34, 74], bonusDice: -2 })] })), /懲罰骰 2 顆/);
  const free = { ...check, expression: '2d6+2', diceValues: [3, 5], total: 10, skillName: null, target: null, difficulty: null, resultLabel: null };
  assert.match(text(html({ entries: [roll(free)] })), /2d6\+2 → 10.*3、5/);
});

test('暗骰：看得到的標示暗骰，看不到的只寫進行了一次暗骰', () => {
  assert.match(text(html({ entries: [roll(check, true)] })), /暗骰.*34/);
  const hidden = text(html({ entries: [roll(null, true)] }));
  assert.match(hidden, /林晏 進行了一次暗骰/);
  assert.doesNotMatch(hidden, /→/);
});

test('訊息的標示：線索、場外、私訊對象、NPC、已編輯、圖片', () => {
  const line = (changes: Partial<SessionLogMessage>) => text(html({ entries: [message(changes)] }));
  assert.match(line({ channel: 'clue' }), /線索/);
  assert.match(line({ channel: 'ooc' }), /場外/);
  assert.match(line({ channel: 'whisper', recipientName: '主持人' }), /私訊.*林晏 → 主持人/);
  assert.match(line({ isNpc: true, speakerName: '車掌' }), /NPC.*車掌/);
  assert.match(line({ isEdited: true }), /你好.*（已編輯）/);
  assert.match(line({ hasImage: true, body: '' }), /［圖片］/);
});

test('時間用匯出者的時區，換日時有日期標題', () => {
  const result = html({ entries: [
    message({ createdAt: '2026-12-16T15:59:00.000Z' }), message({ createdAt: '2026-12-16T16:00:00.000Z' }), message({ createdAt: '2026-12-16T16:05:00.000Z' }),
  ] });
  assert.deepEqual([...result.matchAll(/<h3>([^<]+)<\/h3>/g)].map((match) => match[1]), ['2026-12-16', '2026-12-17']);
  assert.ok(result.includes('23:59') && result.includes('00:00') && !result.includes('24:00'));
});

test('備忘錄放在時間軸後面，沒有勾選就不出現', () => {
  const result = html({ entries: [message()], note: '第一行\n第二行' });
  assert.ok(result.indexOf('第一行\n第二行') > result.indexOf('你好'));
  assert.ok(!html({ entries: [message()] }).includes('備忘錄'));
});

test('File name：照範例把不能用的字元換成 _，讀不到劇本名稱時用房號', () => {
  const name = (scriptTitle: string | null) => sessionLogFileName({ ...emptyLog, scriptTitle }, TAIPEI);
  assert.equal(name('第七位乘客：終章?'), '團錄_第七位乘客：終章__2026-12-16.html');
  assert.equal(name('a\\b/c:d*e"f<g>h|i\nj'), '團錄_a_b_c_d_e_f_g_h_i_j_2026-12-16.html');
  assert.equal(name(null), '團錄_ABC123_2026-12-16.html');
  assert.equal(sessionLogFileName({ ...emptyLog, exportedAt: '2026-12-16T16:30:00.000Z' }, TAIPEI), '團錄_第七位乘客_2026-12-17.html');
});

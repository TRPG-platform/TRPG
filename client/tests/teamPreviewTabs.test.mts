import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PREVIEW_TABS, activePreviewPath } from '../src/features/team-preview/previewTabs.ts';
import { isTeamPreview } from '../src/features/team-preview/previewMode.ts';

// 測試網站底部預覽頁籤（只在測試網站分支）

test('預覽頁籤只有六個：首頁、帳號設定、劇本庫、角色卡、房間大廳、遊戲房', () => {
  assert.deepEqual(PREVIEW_TABS.map((tab) => tab.label), ['首頁', '帳號設定', '劇本庫', '角色卡', '房間大廳', '遊戲房']);
  const rooms = PREVIEW_TABS.filter((tab) => tab.views);
  assert.deepEqual(rooms.map((tab) => tab.label), ['房間大廳', '遊戲房']);
});

test('目前頁面對應的頁籤：GM 和 PL 視角分開標示', () => {
  assert.equal(activePreviewPath('/scripts', ''), '/scripts');
  assert.equal(activePreviewPath('/rooms/A7F3K9', ''), '/rooms/A7F3K9');
  assert.equal(activePreviewPath('/rooms/A7F3K9', '?view=pl'), '/rooms/A7F3K9?view=pl');
  assert.equal(activePreviewPath('/rooms/PREVW1/game', ''), '/rooms/PREVW1/game');
  assert.equal(activePreviewPath('/rooms/PREVW1/game', '?view=pl&x=1'), '/rooms/PREVW1/game?view=pl');
  assert.equal(activePreviewPath('/donate', ''), null);
});

test('沒有 sessionStorage 的環境（伺服器、測試）不會進入預覽模式', () => {
  assert.equal(isTeamPreview, false);
});

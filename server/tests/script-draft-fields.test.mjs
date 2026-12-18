import test from 'node:test';
import assert from 'node:assert/strict';
import { validateScriptFields } from '../src/scripts/script-fields.ts';
const draft = { title: '', synopsis: '', coverUrl: null, ruleSystem: 'CoC 7e', category: '', tags: [], playerMin: null, playerMax: null, estimatedHoursMin: null, estimatedHoursMax: null, content: { chapters: [], scenes: [], npcs: [] } };
test('空白草稿可暫存，正式發布仍須完整必填內容', () => {
  assert.doesNotThrow(() => validateScriptFields(draft, false));
  assert.throws(() => validateScriptFields(draft, true), /必填/);
  const complete = { ...draft, title: '測試', synopsis: '簡介', coverUrl: 'https://example.com/cover.png', content: { scenes: [{ imageUrl: 'https://example.com/scene.png' }] } };
  assert.doesNotThrow(() => validateScriptFields(complete, true));
  for (const key of ['title', 'synopsis', 'coverUrl']) assert.throws(() => validateScriptFields({ ...complete, [key]: '' }, true), /必填/);
  assert.throws(() => validateScriptFields({ ...complete, content: { scenes: [] } }, true), /必填/);
});
test('草稿仍驗證欄位長度與非法圖片網址', () => {
  assert.throws(() => validateScriptFields({ ...draft, title: '字'.repeat(21) }, false));
  assert.throws(() => validateScriptFields({ ...draft, coverUrl: 'javascript:alert(1)' }, false));
});


test('後端草稿與發布皆只接受 CoC 7e', () => {
  const complete = { ...draft, title: '測試', synopsis: '簡介', coverUrl: 'https://example.com/cover.png', content: { scenes: [{ imageUrl: 'https://example.com/scene.png' }] } };
  for (const required of [false, true]) {
    assert.doesNotThrow(() => validateScriptFields(complete, required));
    for (const ruleSystem of ['CoC 6e', 'CoC 5e', 'unknown']) {
      assert.throws(() => validateScriptFields({ ...complete, ruleSystem }, required), /目前僅支援 CoC 7e/);
    }
  }
});

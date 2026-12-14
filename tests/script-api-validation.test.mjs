import fs from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

const source = fs.readFileSync(new URL('../server/src/scripts/script-validation.ts', import.meta.url), 'utf8');
const context = vm.createContext({});
vm.runInContext(stripTypeScriptTypes(source.replace(/^export /gm, '')), context);
const { resolveScriptStatus, validateScriptContent } = context;

test('publication preserves gameplay progress and never completes a new script', () => {
  assert.equal(resolveScriptStatus(undefined, false), 'draft');
  assert.equal(resolveScriptStatus(undefined, true), 'published');
  assert.equal(resolveScriptStatus('draft', true), 'published');
  for (const status of ['published', 'in-progress', 'completed']) {
    for (const publish of [undefined, false, true]) {
      assert.equal(resolveScriptStatus(status, publish), status);
    }
  }
  for (const publish of ['true', 1, null, {}]) {
    assert.throws(() => resolveScriptStatus('draft', publish));
  }
  assert.throws(() => resolveScriptStatus('unknown', true));
});

const entry = (id, extra = {}) => ({ id, name: '', notes: '', ...extra });
const content = (scenes = []) => ({ chapters: [entry('chapter')], scenes, npcs: [] });

test('valid content preserves order, text and scene hierarchy without mutation', () => {
  const value = content([
    entry('door', { parentId: 'room', actions: [{ id: 'open', action: 'Open', content: 'Locked' }] }),
    entry('room', { parentId: null }),
  ]);
  value.npcs.push(entry('npc'));
  const before = JSON.stringify(value);
  validateScriptContent(value);
  assert.equal(JSON.stringify(value), before);
  validateScriptContent(content());
});

test('rejects orphan, self, cycle, empty-parent and third-level scenes', () => {
  for (const scenes of [
    [entry('one', { parentId: 'missing' })],
    [entry('one', { parentId: 'one' })],
    [entry('one', { parentId: 'two' }), entry('two', { parentId: 'one' })],
    [entry('one', { parentId: '' })],
    [entry('one'), entry('two', { parentId: 'one' }), entry('three', { parentId: 'two' })],
  ]) assert.throws(() => validateScriptContent(content(scenes)));
});

test('rejects incomplete content, duplicate ids and malformed action text', () => {
  for (const value of [
    null, {}, { chapters: [], scenes: [] },
    content([entry('same'), entry('same')]),
    content([entry('room', { actions: [{ id: 'one', action: 42, content: '' }] })]),
    content([entry('room', { actions: [{ id: 'one', action: '', content: '' }, { id: 'one', action: '', content: '' }] })]),
    { ...content(), npcs: [entry('npc', { notes: null })] },
  ]) assert.throws(() => validateScriptContent(value));
});


test('chapter scenes reject missing chapters and investigation locations across chapters', () => {
  const value = content([entry('room', { chapterId: 'chapter' }), entry('desk', { parentId: 'room', chapterId: 'chapter' })]);
  value.chapters.push(entry('next'));
  validateScriptContent(value);
  value.scenes[1].chapterId = 'next';
  assert.throws(() => validateScriptContent(value));
  value.scenes[1].chapterId = 'missing';
  assert.throws(() => validateScriptContent(value));
  value.scenes[1].chapterId = null;
  assert.throws(() => validateScriptContent(value));
  delete value.scenes[1].chapterId;
  validateScriptContent(value);
  delete value.scenes[0].chapterId;
  value.scenes[1].chapterId = 'next';
  assert.throws(() => validateScriptContent(value));
});

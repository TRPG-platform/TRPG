import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeOpeningBackground, scriptBackgrounds } from '../server/src/scripts/script-backgrounds.ts';

function database(content, current = null) {
  const writes = [];
  return { writes,
    room: { findUnique: async () => ({ gmId: 'gm', scriptId: 'script' }) },
    script: { findFirst: async () => ({ id: 'script', ownerId: 'gm', content }) },
    roomScene: { findUnique: async () => current, upsert: async value => { writes.push(value); } },
  };
}

test('opening background follows chapter order, skips investigations and persists once', async () => {
  const db = database({ chapters: [{ id: 'first' }, { id: 'second' }], scenes: [
    { id: 'second-scene', chapterId: 'second', name: 'Second', imageUrl: 'https://example.test/second.png' },
    { id: 'first-empty', chapterId: 'first', name: 'Empty' },
    { id: 'child', parentId: 'first-empty', name: 'Child', imageUrl: 'https://example.test/child.png' },
    { id: 'first-scene', chapterId: 'first', name: 'First', imageUrl: 'https://example.test/first.png' },
  ] });
  const assets = await scriptBackgrounds(db, 'room');
  assert.equal(assets[0].name, 'First');
  await initializeOpeningBackground(db, 'room');
  assert.equal(db.writes.length, 1);
  assert.equal(db.writes[0].create.backgroundAssetId, assets[0].id);
  assert.equal(db.writes[0].update.caption, 'First');
});

test('opening does not overwrite a GM-selected background or fail on old imageless scripts', async () => {
  const selected = database({ scenes: [] }, { backgroundAssetId: 'existing' });
  await initializeOpeningBackground(selected, 'room');
  assert.equal(selected.writes.length, 0);
  const empty = database({ scenes: [] });
  await initializeOpeningBackground(empty, 'room');
  assert.equal(empty.writes.length, 0);
  const legacy = database({ scenes: [{ id: 'old', name: 'Old scene', imageUrl: 'https://example.test/old.png' }] });
  await initializeOpeningBackground(legacy, 'room');
  assert.equal(legacy.writes[0].create.caption, 'Old scene');
});

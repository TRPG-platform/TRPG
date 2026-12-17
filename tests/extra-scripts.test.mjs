import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { URL } from 'node:url';
import { ALL_SKILLS } from '../shared/dist/index.js';
import { validateScriptFields } from '../server/src/scripts/script-fields.ts';

const skills = new Set(ALL_SKILLS.map(skill => skill.name.replace(/^＊/, '')));

for (const name of ['stopped-clock-inn', 'classroom-thirteen', 'snow-station', 'last-metro']) {
  test(`${name} is a complete script with images, chapters and known skills`, () => {
    const script = JSON.parse(fs.readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
    validateScriptFields(script);
    const { chapters, scenes, npcs } = script.content;
    const roots = scenes.filter(scene => !scene.parentId);
    assert.equal(chapters.length, 4);
    assert.equal(roots.length, 8);
    assert.ok(npcs.length >= 8);
    for (const chapter of chapters) assert.equal(roots.filter(scene => scene.chapterId === chapter.id).length, 2);
    for (const root of roots) {
      const children = scenes.filter(scene => scene.parentId === root.id);
      assert.equal(children.length, 5);
      for (const child of children) {
        assert.equal(child.chapterId, root.chapterId);
        assert.ok(skills.has(child.notes.replace('檢定：', '')), `${child.name} ${child.notes}`);
      }
    }
    const ids = [...chapters, ...scenes, ...npcs].map(item => item.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const item of [...roots, ...npcs, { imageUrl: script.coverUrl }]) {
      const path = /^https:\/\/raw\.githubusercontent\.com\/TRPG-platform\/TRPG\/[0-9a-f]{40}\/(docs\/.+)$/.exec(item.imageUrl)?.[1];
      assert.ok(path && fs.existsSync(new URL(`../${path}`, import.meta.url)), item.imageUrl);
    }
  });
}

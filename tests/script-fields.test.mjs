import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { URL } from 'node:url';
import { validateScriptFields } from '../server/src/scripts/script-fields.ts';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/seventh-passenger.json', import.meta.url), 'utf8'));

test('seventh passenger accepts exact field boundaries and optional empty ranges', () => {
  validateScriptFields(fixture);
  validateScriptFields({ ...fixture, title: '字'.repeat(20), synopsis: '字'.repeat(500),
    tags: Array.from({ length: 5 }, (_, i) => String(i).repeat(8)), playerMin: 1, playerMax: 10,
    estimatedHoursMin: 1, estimatedHoursMax: 24 });
  validateScriptFields({ ...fixture, playerMin: null, playerMax: null, estimatedHoursMin: null, estimatedHoursMax: null });
});

test('seventh passenger rejects invalid metadata and incomplete ranges', () => {
  for (const changes of [
    { title: '' }, { title: '  ' }, { title: '字'.repeat(21) }, { synopsis: '字'.repeat(501) },
    { ruleSystem: 'unknown' }, { category: 'unknown' }, { tags: Array(6).fill('測試') },
    { tags: ['字'.repeat(9)] }, { tags: [' '] }, { playerMin: 0 }, { playerMax: 11 },
    { playerMin: 5, playerMax: 4 }, { playerMin: null }, { playerMin: 1.5 },
    { estimatedHoursMin: 5, estimatedHoursMax: 4 }, { estimatedHoursMax: 25 }, { estimatedHoursMin: null },
    { coverUrl: 'javascript:alert(1)' }, { coverUrl: 'script-image:local' }, { coverUrl: 'data:image/png;base64,abc' },
  ]) assert.throws(() => validateScriptFields({ ...fixture, ...changes }), JSON.stringify(changes));
});

test('scene limit counts parents only and image references are checked', () => {
  const scene = { id: 'room', name: '', notes: '', parentId: null, imageUrl: 'https://example.test/scene.png' };
  validateScriptFields({ ...fixture, content: { ...fixture.content, scenes: Array.from({ length: 50 }, (_, i) => ({ ...scene, id: String(i) })) } });
  assert.throws(() => validateScriptFields({ ...fixture, content: { ...fixture.content, scenes: Array.from({ length: 51 }, (_, i) => ({ ...scene, id: String(i) })) } }));
  assert.throws(() => validateScriptFields({ ...fixture, content: { ...fixture.content, npcs: [{ id: 'npc', name: '', notes: '', imageUrl: 'blob:local' }] } }));
  assert.equal(fixture.content.scenes.filter(scene => !scene.parentId).length, 6);
  assert.equal(fixture.content.scenes.filter(scene => scene.parentId).length, 30);
});


test('drafts require synopsis, cover and at least one top-level scene image', () => {
  for (const change of [{ synopsis: '' }, { synopsis: '   ' }, { coverUrl: null }, { coverUrl: ' ' },
    { content: { ...fixture.content, scenes: [] } },
    { content: { ...fixture.content, scenes: [{id:'root',name:'Root',notes:''}, {id:'child',name:'Child',notes:'',parentId:'root',imageUrl:'https://example.test/child.png'}] } },
  ]) assert.throws(() => validateScriptFields({ ...fixture, ...change }));
  validateScriptFields({ ...fixture, content: { ...fixture.content, scenes: [
    {id:'empty',name:'Empty',notes:''}, {id:'pictured',name:'Pictured',notes:'',imageUrl:'https://example.test/scene.png'},
  ] } });
});

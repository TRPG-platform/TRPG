import test from 'node:test';
import assert from 'node:assert/strict';
import { versionedImageUrl, versionedContent } from '../server/src/scripts/script-image-url.ts';

test('legacy image references upgrade without mutating stored content or external URLs', () => {
  const old = '/api/script-images/00000000-0000-4000-8000-000000000001.png';
  const expected = old.replace('/api/script-images/', '/api/v1/scripts/images/');
  assert.equal(versionedImageUrl(old), expected);
  assert.equal(versionedImageUrl(expected), expected);
  assert.equal(versionedImageUrl(old.replace('/api/', '/api/v1/')), expected);
  assert.equal(versionedImageUrl('https://example.com/api/script-images/image.png'), 'https://example.com/api/script-images/image.png');
  const input = { chapters: [{ id: 'chapter', name: '第七位乘客', notes: old }],
    scenes: [{ id: 'room', imageUrl: old }], npcs: [{ id: 'npc', imageUrl: old }] };
  const before = JSON.stringify(input);
  const output = versionedContent(input);
  assert.equal(output.scenes[0].imageUrl, expected);
  assert.equal(output.npcs[0].imageUrl, expected);
  assert.equal(output.chapters[0].notes, old);
  assert.equal(JSON.stringify(input), before);
});

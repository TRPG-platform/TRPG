import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { URL } from 'node:url';
import { scriptSummary, scriptDetail } from '../server/src/scripts/script-serializer.ts';

test('explicit DTO serializes dates/status and excludes stored/internal fields', () => {
  const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/seventh-passenger.json', import.meta.url), 'utf8'));
  const stored = { ...fixture, id: 'sample', ownerId: 'owner', status: 'in_progress',
    createdAt: new Date('2026-12-08T00:00:00Z'), updatedAt: new Date('2026-12-08T01:00:00Z'),
    passwordHash: 'must-not-leak', token: 'must-not-leak', deletedAt: null,
  };
  stored.content.npcs[0].internalNote = 'must-not-leak';
  const before = JSON.stringify(stored);
  const summary = scriptSummary(stored);
  const detail = scriptDetail(stored);
  assert.equal(summary.sceneCount, 6);
  assert.equal(summary.status, 'in-progress');
  assert.equal(summary.updatedAt, '2026-12-08T01:00:00.000Z');
  assert.equal('content' in summary, false);
  for (const key of ['passwordHash', 'token', 'deletedAt']) assert.equal(key in detail, false);
  assert.equal('internalNote' in detail.content.npcs[0], false);
  assert.equal(detail.content.chapters.length, 4);
  assert.equal(detail.content.scenes.length, 36);
  assert.equal(detail.content.npcs.length, 8);
  assert.equal(JSON.stringify(stored), before);
});


test('scene chapter ownership survives the API DTO without changing other chapters', () => {
  const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/seventh-passenger.json', import.meta.url), 'utf8'));
  const chapterId = fixture.content.chapters[1].id;
  fixture.content.scenes[0].chapterId = chapterId;
  const result = scriptDetail({ ...fixture, id: 'test', ownerId: 'owner', status: 'draft', createdAt: new Date(), updatedAt: new Date() });
  assert.equal(result.content.scenes[0].chapterId, chapterId);
  assert.equal(result.content.scenes[1].chapterId, undefined);
});

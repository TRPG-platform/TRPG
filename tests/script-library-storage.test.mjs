import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';
import { webcrypto } from 'node:crypto';
import test from 'node:test';

test('script storage: isolation, reload, legacy preservation and write failures', () => {
const sampleSource = fs.readFileSync(new URL('../client/src/pages/scriptSamples.ts', import.meta.url), 'utf8');
const scriptSamples = vm.runInNewContext('(' + sampleSource.slice(sampleSource.indexOf('= [') + 2).trim().replace(/;$/, '') + ')');
const moduleSource = fs.readFileSync(new URL('../client/src/data/scriptLibrary.ts', import.meta.url), 'utf8');
const source = stripTypeScriptTypes(moduleSource.replace(/^import .*;\n/gm, '').replace(/^export /gm, ''));
const values = new Map();
let blockedWrite = false;
const context = vm.createContext({ scriptSamples, crypto: webcrypto, localStorage: {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => { if (blockedWrite) throw Error('quota'); values.set(key, value); },
} });
vm.runInContext(source, context);
const run = (code) => vm.runInContext(code, context);
assert.equal(run('getScriptCards().length'), 6);
assert.equal(run('getScriptDraft("library").title'), '夜行的圖書館');
assert.equal(run('getScriptDraft("unknown")'), null);
run('var first = getScriptDraft("library"); first.title = "Edited A"; first.chapters[0].notes = "Only A"; saveScript("library", first, false);');
assert.equal(run('getScriptDraft("library").chapters[0].notes'), 'Only A');
assert.equal(run('getScriptDraft("greenhouse").title'), '玻璃溫室的花');
assert.equal(run('getScriptCards().find(card => card.id === "library").title'), 'Edited A');
run('var created = createScriptDraft(); created.title = "New script"; saveScript("new-123", created, false);');
assert.equal(run('getScriptCards().length'), 7);
assert.equal(run('getScriptCards()[0].id'), 'new-123');
assert.equal(run('createScriptDraft().title'), '');
assert.equal(run('createScriptDraft().chapters[0].notes'), '');
assert.equal(run('getScriptDraft("new-123").title'), 'New script');
assert.equal(run('getScriptDraft("new-123").chapters[0].notes'), '');
blockedWrite = true;
assert.throws(() => run('first.title = "Must not save"; saveScript("library", first, false);'));
assert.equal(run('getScriptDraft("library").title'), 'Edited A');
blockedWrite = false;
values.set('takoyaki.script-editor.draft', run('JSON.stringify({...createScriptDraft(), title:"Legacy draft", assets:[{id:"old",name:"Prop",notes:"keep"}]})'));
assert.equal(run('getScriptDraft("legacy-draft").assets[0].notes'), 'keep');
assert.equal(run('getScriptCards().filter(card => card.id === "legacy-draft").length'), 1);
run('var legacy = getScriptDraft("legacy-draft"); legacy.title = "Migrated"; saveScript("legacy-draft", legacy, false);');
assert.equal(run('getScriptCards().filter(card => card.id === "legacy-draft").length'), 1);
assert.equal(run('getScriptDraft("legacy-draft").title'), 'Migrated');
assert.ok(values.has('takoyaki.script-editor.draft'));
const storageKey = [...values.keys()].find(key => !key.endsWith('.draft'));
const beforeCorruption = values.get(storageKey);
values.set(storageKey, '{broken');
assert.throws(() => run('saveScript("new-456", createScriptDraft(), false)'));
assert.equal(values.get(storageKey), '{broken');
values.set(storageKey, beforeCorruption);
const createdAt = run('getScriptCards().find(card => card.id === "new-123").createdAt');
run('created.title = "Updated new script"; saveScript("new-123", created, false);');
assert.equal(run('getScriptCards().find(card => card.id === "new-123").createdAt'), createdAt);
const recordsForSorting = JSON.parse(values.get(storageKey));
for (const record of recordsForSorting) {
  if (record.id === 'library') {
    record.createdAt = '2026-01-01T00:00:00Z';
    record.updatedAt = '2026-12-03T00:00:00Z';
  }
  if (record.id === 'new-123') {
    record.createdAt = '2026-02-01T00:00:00Z';
    record.updatedAt = '2026-02-01T00:00:00Z';
  }
}
values.set(storageKey, JSON.stringify(recordsForSorting));
run('var sortable = getScriptCards().filter(card => ["library", "new-123"].includes(card.id));');
assert.equal(run('sortScriptCards(sortable, "updated", []).map(card => card.id).join()'), 'library,new-123');
assert.equal(run('sortScriptCards(sortable, "created", []).map(card => card.id).join()'), 'new-123,library');
assert.equal(run('sortScriptCards(sortable, "created", ["library"]).map(card => card.id).join()'), 'library,new-123');
delete recordsForSorting.find(record => record.id === 'new-123').createdAt;
values.set(storageKey, JSON.stringify(recordsForSorting));
assert.equal(run('getScriptCards().find(card => card.id === "new-123").createdAt'), '2026-02-01T00:00:00Z');
blockedWrite = true;
assert.throws(() => run('deleteScript("library")'));
assert.equal(run('getScriptCards().some(card => card.id === "library")'), true);
blockedWrite = false;
run('deleteScript("library")');
assert.equal(run('getScriptDraft("library")'), null);
assert.equal(run('getScriptCards().some(card => card.id === "library")'), false);
assert.equal(run('getScriptCards().some(card => card.id === "library")'), false);
assert.equal(run('getScriptDraft("greenhouse").title'), '玻璃溫室的花');
assert.throws(() => run('saveScript("library", first, false)'));
run('deleteScript("new-123"); deleteScript("legacy-draft");');
assert.equal(run('getScriptDraft("new-123")'), null);
assert.equal(run('getScriptDraft("legacy-draft")'), null);
assert.equal(run('getScriptCards().some(card => card.id === "legacy-draft")'), false);
assert.equal(JSON.parse(values.get(storageKey)).find(record => record.id === 'new-123').draft.title, '');
const afterDelete = values.get(storageKey);
run('deleteScript("never-saved")');
assert.equal(values.get(storageKey), afterDelete);
run('var timed = createScriptDraft(); timed.title = "Timed script"; saveScript("timed", timed, false, {createdAt:"2026-12-03T05:00:00Z", updatedAt:"2026-12-03T05:01:23Z"});');
assert.equal(run('getScriptTimes("timed").createdAt'), '2026-12-03T05:00:00Z');
assert.equal(run('getScriptTimes("timed").updatedAt'), '2026-12-03T05:01:23Z');
run('timed.title = "Later edit"; saveScript("timed", timed, false, {createdAt:"2027-01-01T00:00:00Z", updatedAt:"2026-12-03T05:10:00Z"});');
assert.equal(run('getScriptTimes("timed").createdAt'), '2026-12-03T05:00:00Z');
assert.equal(run('getScriptTimes("timed").updatedAt'), '2026-12-03T05:10:00Z');
blockedWrite = true;
assert.throws(() => run('saveScript("timed", timed, false, {createdAt:"", updatedAt:"2026-12-03T06:00:00Z"})'));
assert.equal(run('getScriptTimes("timed").updatedAt'), '2026-12-03T05:10:00Z');
blockedWrite = false;


});

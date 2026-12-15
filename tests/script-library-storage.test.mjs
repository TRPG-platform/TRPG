import fs from 'node:fs';
import { URL } from 'node:url';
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
run(`
  var hierarchy = createScriptDraft();
  hierarchy.title = '場景階層測試';
  hierarchy.scenes = [
    {id:'east', name:'東邊藏書區', notes:'大場景', image:'script-image:east'},
    {id:'shelf', name:'書架', notes:'可調查', parentId:'east', image:'script-image:shelf'},
    {id:'door', name:'鎖上的鐵門', notes:'上鎖', parentId:'east'},
    {id:'floor', name:'地板', notes:'足跡', parentId:'east'},
    {id:'west', name:'西邊走廊', notes:''},
  ];
  hierarchy.npcs = [{id:'librarian', name:'管理員', notes:'NPC 資料', image:'script-image:npc'}];
  saveScript('hierarchy', hierarchy, false);
`);
assert.equal(run('getScriptDraft("hierarchy").scenes.find(scene => scene.id === "shelf").parentId'), 'east');
assert.equal(run('getScriptDraft("hierarchy").scenes.find(scene => scene.id === "shelf").image'), 'script-image:shelf');
assert.equal(run('getScriptDraft("hierarchy").npcs[0].image'), 'script-image:npc');
assert.equal(run('getScriptCards().find(card => card.id === "hierarchy").scenes'), 2);
assert.equal(run('removeScriptScene(hierarchy.scenes, "east").map(scene => scene.id).join()'), 'west');
assert.equal(run('removeScriptScene(hierarchy.scenes, "shelf").length'), 4);
assert.equal(run('hierarchy.scenes.length'), 5);
assert.throws(() => run('var brokenScene = createScriptDraft(); brokenScene.scenes = [{id:"orphan",name:"Orphan",notes:"",parentId:"missing"}]; saveScript("broken-scene",brokenScene,false);'));
assert.throws(() => run('var deepScene = createScriptDraft(); deepScene.scenes = [{id:"one",name:"One",notes:""},{id:"two",name:"Two",notes:"",parentId:"one"},{id:"three",name:"Three",notes:"",parentId:"two"}]; saveScript("deep-scene",deepScene,false);'));
assert.throws(() => run('var badImage = createScriptDraft(); badImage.npcs = [{id:"bad",name:"Bad",notes:"",image:42}]; saveScript("bad-image",badImage,false);'));
run(`
  var oldAssets = createScriptDraft();
  delete oldAssets.assetMigrationVersion;
  oldAssets.title = '舊素材測試';
  oldAssets.assets = [
    {id:'background', kind:'背景', name:'舊背景', notes:'環境', image:'data:image/png;base64,old'},
    {id:'portrait', kind:'立繪', name:'舊立繪', notes:'身分', image:'data:image/png;base64,npc'},
    {id:'prop', kind:'道具', name:'舊鑰匙', notes:'線索'},
  ];
  saveScript('old-assets', oldAssets, false);
`);
assert.equal(run('getScriptDraft("old-assets").scenes[0].name'), '舊背景');
assert.equal(run('getScriptDraft("old-assets").npcs[0].name'), '舊立繪');
assert.equal(run('getScriptDraft("old-assets").assets[2].notes'), '線索');
run('var migrated = getScriptDraft("old-assets"); saveScript("old-assets", migrated, false);');
assert.equal(run('getScriptDraft("old-assets").scenes.length'), 3);
assert.equal(run('getScriptDraft("old-assets").scenes.find(scene => scene.id === "asset-prop-prop").parentId'), 'asset-imported-props');
run('migrated.scenes = []; migrated.npcs = []; saveScript("old-assets", migrated, false);');
assert.equal(run('getScriptDraft("old-assets").scenes.length'), 0);
assert.equal(run('getScriptDraft("old-assets").npcs.length'), 0);
run(`
  var actionDraft = createScriptDraft();
  actionDraft.title = 'PL 行動測試';
  actionDraft.scenes = [
    {id:'room',name:'場景',notes:'環境敘述',actions:[{id:'look',action:'觀察四周',content:'看到一道鐵門'}]},
    {id:'shelf-detail',name:'書架',parentId:'room',notes:'調查處敘述',image:'script-image:shelf',actions:[
      {id:'search',action:'調查書架',content:'找到一把鑰匙'},
      {id:'move',action:'移動書架',content:'露出隱藏通道'},
    ]},
  ];
  saveScript('actions',actionDraft,false);
`);
assert.equal(run('getScriptDraft("actions").scenes[1].actions[1].content'), '露出隱藏通道');
assert.equal(run('getScriptDraft("actions").scenes[0].actions[0].content'), '看到一道鐵門');
run('var changedActions = getScriptDraft("actions"); changedActions.scenes[1].actions.shift(); saveScript("actions",changedActions,false);');
assert.equal(run('getScriptDraft("actions").scenes[1].actions.length'), 1);
assert.equal(run('getScriptDraft("actions").scenes[1].image'), 'script-image:shelf');
assert.equal(run('getScriptDraft("actions").scenes[0].notes'), '環境敘述');
assert.throws(() => run('var invalidActions = createScriptDraft(); invalidActions.scenes = [{id:"bad-action",name:"Invalid",notes:"",actions:[{id:"bad",action:42,content:"no"}]}]; saveScript("invalid-actions",invalidActions,false);'));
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

// Publication and gameplay progress are separate transitions.
test('publishing does not complete a game and later saves preserve progress', () => {
  const sampleSource = fs.readFileSync(new URL('../client/src/pages/scriptSamples.ts', import.meta.url), 'utf8');
  const scriptSamples = vm.runInNewContext('(' + sampleSource.slice(sampleSource.indexOf('= [') + 2).trim().replace(/;$/, '') + ')');
  const moduleSource = fs.readFileSync(new URL('../client/src/data/scriptLibrary.ts', import.meta.url), 'utf8');
  const source = stripTypeScriptTypes(moduleSource.replace(/^import .*;\n/gm, '').replace(/^export /gm, ''));
  const values = new Map();
  const context = vm.createContext({ scriptSamples, crypto: webcrypto, localStorage: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }});
  vm.runInContext(source, context);
  const run = code => vm.runInContext(code, context);
  run('var draft = createScriptDraft(); saveScript("fresh", draft, false);');
  const status = id => run('getScriptCards().find(card => card.id === ' + JSON.stringify(id) + ').status');
  assert.equal(status('fresh'), 'draft');
  run('saveScript("fresh", draft, true);');
  assert.equal(status('fresh'), 'published');
  run('saveScript("fresh", draft, false); saveScript("fresh", draft, true);');
  assert.equal(status('fresh'), 'published');
  assert.equal(run('getScriptCards().filter(card => card.id === "fresh").length'), 1);
  for (const [id, expected] of [['library', 'in-progress'], ['snow', 'completed']]) {
    run('saveScript(' + JSON.stringify(id) + ', draft, true);');
    assert.equal(status(id), expected);
    run('saveScript(' + JSON.stringify(id) + ', draft, false);');
    assert.equal(status(id), expected);
  }
  values.set('takoyaki.script-editor.published', run('JSON.stringify(draft)'));
  assert.equal(status('legacy-published'), 'published');
});


test('chapter scene directories stay separate after saving and legacy scenes stay in chapter one', () => {
  const moduleSource = fs.readFileSync(new URL('../client/src/data/scriptLibrary.ts', import.meta.url), 'utf8');
  const source = stripTypeScriptTypes(moduleSource.replace(/^import .*;\n/gm, '').replace(/^export /gm, ''));
  const values = new Map();
  const context = vm.createContext({ scriptSamples: [], crypto: webcrypto, localStorage: {
    getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value),
  } });
  vm.runInContext(source, context);
  const run = code => vm.runInContext(code, context);
  run(`
    var draft = createScriptDraft();
    draft.chapters = [{ id:'one',name:'First',notes:'' },{ id:'two',name:'Second',notes:'' }];
    draft.scenes = [{id:'legacy',name:'Old',notes:''}, {id:'child',parentId:'legacy',name:'Child',notes:''},
      {id:'second',chapterId:'two',name:'New',notes:'Keep me',actions:[{id:'look',action:'Look',content:'Found'}]}];
    saveScript('chapters', draft, false);
  `);
  assert.equal(run("getScriptDraft('chapters').scenes.filter(s => s.chapterId === 'one').length"), 2);
  assert.equal(run("getScriptDraft('chapters').scenes.filter(s => s.chapterId === 'two').length"), 1);
  run("var saved = getScriptDraft('chapters'); saved.chapters[1].name = 'Renamed'; saveScript('chapters', saved, false);");
  assert.equal(run("getScriptDraft('chapters').scenes.find(s => s.id === 'second').chapterId"), 'two');
  assert.equal(run("getScriptDraft('chapters').scenes.find(s => s.id === 'second').actions[0].content"), 'Found');
  assert.throws(() => run("assignSceneChapters(draft.chapters, [{id:'orphan',name:'',notes:'',chapterId:'missing'}])"));
});


test('required prompts report all missing fields and accept a pictured scene in another chapter', () => {
  const source = stripTypeScriptTypes(fs.readFileSync(new URL('../client/src/data/scriptLibrary.ts', import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '').replace(/^export /gm, ''));
  const context = vm.createContext({ scriptSamples: [], crypto: webcrypto });
  vm.runInContext(source, context);
  const run = code => vm.runInContext(code, context);
  assert.equal(run('Object.keys(scriptRequiredErrors(createScriptDraft())).length'), 4);
  run(`var draft = createScriptDraft(); draft.title='Test'; draft.synopsis='Synopsis'; draft.cover='https://example.test/cover.png';
    draft.scenes=[{id:'root',name:'',notes:''},{id:'child',name:'',notes:'',parentId:'root',image:'https://example.test/child.png'}];`);
  assert.equal(run('Object.keys(scriptRequiredErrors(draft)).join()'), 'scenes');
  run("draft.scenes.push({id:'other',chapterId:'second',name:'',notes:'',image:'https://example.test/scene.png'});");
  assert.equal(run('Object.keys(scriptRequiredErrors(draft)).length'), 0);
});

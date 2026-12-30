import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sendWhisper,
  readWhisper,
  setPlaySwitch,
  startPlaySettings,
  readPlaySettings,
} from '../src/data/roomWhispers.ts';

test('room permissions, participants and locked lobby setting', () => {
  const map = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => map.set(key, value),
    },
  });
  const settings = {
    enableEffects: true,
    disallowExistingCharacters: false,
    disallowPlayerUploads: false,
    allowPlayerToPlayerWhispers: true,
    allowGmToPlayerWhispers: true,
  };
  startPlaySettings('room', { ...settings, disallowExistingCharacters: true });
  setPlaySwitch('room', 'enableEffects', false);
  assert.equal(readPlaySettings('room', settings).enableEffects, false);
  setPlaySwitch('room', 'enableEffects', true);
  assert.equal(readPlaySettings('room', settings).enableEffects, true);
  assert.equal(readPlaySettings('room', settings).isSceneFullscreen, undefined);
  setPlaySwitch('room', 'isSceneFullscreen', true);
  assert.equal(readPlaySettings('room', settings).isSceneFullscreen, true);
  const message = {
    role: 'PL' as const,
    name: 'A',
    id: 'test',
    tab: 'dm:b',
    time: 1,
    body: 'secret',
  };
  sendWhisper('room', settings, 'a', 'b', message);
  const key = [...map.keys()].find((k) => k.startsWith('takoyaki.whisper:'))!;
  assert.equal(readWhisper('room', key, 'b')?.peer, 'a');
  assert.equal(readWhisper('room', key, 'gm'), null);
  assert.equal(readWhisper('elsewhere', key, 'a'), null);
  setPlaySwitch('room', 'allowPlayerToPlayerWhispers', false);
  assert.throws(() => sendWhisper('room', settings, 'b', 'a', message));
  assert.ok(readWhisper('room', key, 'a'));
  sendWhisper('room', settings, 'a', 'gm', message);
  assert.equal(readPlaySettings('room', settings).disallowExistingCharacters, true);
});

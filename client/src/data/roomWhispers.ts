import type { GameRoomPreview } from './gameRoomMock';
import type { RoomMessage } from './roomChatPreview';

type Settings = GameRoomPreview['room']['settings'];
export type PlaySwitch =
  'enableEffects' | 'allowGmToPlayerWhispers' | 'allowPlayerToPlayerWhispers' | 'isSceneFullscreen';
const configPrefix = (room: string) => 'takoyaki.play-settings:' + room + ':';
export function readPlaySettings(room: string, defaults: Settings) {
  const settings = { ...defaults };
  for (const key of [
    'enableEffects',
    'disallowExistingCharacters',
    'allowGmToPlayerWhispers',
    'allowPlayerToPlayerWhispers',
    'isSceneFullscreen',
  ] as const) {
    const stored = localStorage.getItem(configPrefix(room) + key);
    if (stored !== null) settings[key] = stored === 'true';
  }
  return settings;
}
export function startPlaySettings(room: string, settings: Settings) {
  for (const key of [
    'enableEffects',
    'disallowExistingCharacters',
    'allowGmToPlayerWhispers',
    'allowPlayerToPlayerWhispers',
  ] as const)
    localStorage.setItem(configPrefix(room) + key, String(settings[key]));
}
export function setPlaySwitch(room: string, key: PlaySwitch, value: boolean) {
  localStorage.setItem(configPrefix(room) + key, String(value));
}
export function isSettingsChange(room: string, key: string | null) {
  return key === null || key.startsWith(configPrefix(room));
}
export function whisperAllowed(settings: Settings, me: string, peer: string) {
  return (
    me !== peer &&
    (me === 'gm' || peer === 'gm'
      ? settings.allowGmToPlayerWhispers
      : settings.allowPlayerToPlayerWhispers)
  );
}
const dmPrefix = (room: string) => 'takoyaki.whisper:' + room + ':';
export function readWhisper(room: string, key: string, me: string) {
  if (!key.startsWith(dmPrefix(room))) return null;
  try {
    const [from, to, id] = JSON.parse(key.slice(dmPrefix(room).length)) as string[];
    if (from !== me && to !== me) return null;
    const message: RoomMessage = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (!message || message.id !== id || typeof message.body !== 'string') return null;
    const peer = from === me ? to : from;
    return { peer, message: { ...message, tab: 'dm:' + peer } };
  } catch {
    return null;
  }
}
export function sendWhisper(
  room: string,
  defaults: Settings,
  me: string,
  peer: string,
  message: RoomMessage,
) {
  if (!whisperAllowed(readPlaySettings(room, defaults), me, peer))
    throw new Error('這個密語頻道已關閉。');
  const key = dmPrefix(room) + JSON.stringify([me, peer, message.id]);
  localStorage.setItem(key, JSON.stringify(message));
}

export function updateWhisper(room: string, me: string, message: RoomMessage) {
  for (const key of Object.keys(localStorage)) {
    const entry = readWhisper(room, key, me);
    if (entry?.message.id === message.id) {
      const original = JSON.parse(localStorage.getItem(key) ?? 'null') as RoomMessage;
      if (message.deleted) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify({ ...message, tab: original.tab }));
      return;
    }
  }
  throw new Error('找不到訊息');
}

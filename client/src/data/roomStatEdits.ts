import { clampStatus } from '@takoyaki/shared';
import type { GameRoomPreview } from './gameRoomMock';

type Player = GameRoomPreview['players'][number];
export type RoomStatPlayer = Pick<Player, 'id' | 'name' | 'occupation' | 'hp' | 'mp' | 'san'> & {
  attributes: readonly (readonly [string, number])[];
};
export type StatChanges = Record<string, number>;
export type RoomStatActor = { role: 'gm' | 'pl'; characterId: string; readOnly: boolean };
type StatField = { label: string; value: number; min: number; max: number };

export function canEditRoomStats(actor: RoomStatActor, characterId: string) {
  return !actor.readOnly && (actor.role === 'gm' || actor.characterId === characterId);
}

export function roomStatFields(player: RoomStatPlayer): StatField[] {
  const status = (['hp', 'mp', 'san'] as const).map((key) => {
    const [value, max] = player[key].split('/').map(Number);
    return { label: key.toUpperCase(), value, min: 0, max };
  });
  return [
    ...status,
    ...player.attributes.map(([label, value]) => ({
      label,
      value,
      min: label === '幸運' ? 0 : 1,
      max: 99,
    })),
  ];
}

export function mergeRoomStatEdits(
  actor: RoomStatActor,
  id: string,
  fields: StatField[],
  previous: StatChanges,
  changes: StatChanges,
) {
  if (!canEditRoomStats(actor, id)) throw new Error('你無法編輯這個角色。');
  const merged = { ...previous };
  for (const [label, value] of Object.entries(changes)) {
    const field = fields.find((item) => item.label === label);
    if (!field || !Number.isSafeInteger(value)) throw new Error('請輸入有效的整數。');
    if (actor.role === 'pl' && field.min !== 0)
      throw new Error('玩家只能修改目前狀態的數值。');
    merged[label] = Math.max(field.min, clampStatus(value, field.max));
  }
  return merged;
}

function statKey(roomId: string, id: string) {
  return `takoyaki.room-stats:${roomId}:${id}`;
}

function readEdits(key: string): StatChanges {
  const raw = localStorage.getItem(key);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return Object.fromEntries(
        Object.entries(parsed).filter(([, value]) => Number.isSafeInteger(value)),
      );
    }
  } catch {
    // 舊版或損壞的草稿回到房間的初始數值。
  }
  return {};
}

export function editedRoomPlayer(roomId: string, player: Player): Player {
  let edits: StatChanges;
  try {
    edits = readEdits(statKey(roomId, player.id));
  } catch {
    return player;
  }
  const fields = roomStatFields(player);
  const values = new Map(
    fields.map(({ label, min, max, value }) => [
      label,
      Math.max(min, clampStatus(edits[label] ?? value, max)),
    ]),
  );
  const gauge = (key: 'hp' | 'mp' | 'san') =>
    `${values.get(key.toUpperCase())}/${player[key].split('/')[1]}`;
  return {
    ...player,
    hp: gauge('hp'),
    mp: gauge('mp'),
    san: gauge('san'),
    attributes: player.attributes.map(
      ([label, value]) => [label, values.get(label) ?? value] as const,
    ),
  };
}

export async function saveRoomStats(
  roomId: string,
  actor: RoomStatActor,
  player: Player,
  changes: StatChanges,
) {
  const key = statKey(roomId, player.id);
  function save() {
    const merged = mergeRoomStatEdits(
      actor,
      player.id,
      roomStatFields(player),
      readEdits(key),
      changes,
    );
    localStorage.setItem(key, JSON.stringify(merged));
  }
  if (navigator.locks) await navigator.locks.request(key, save);
  else save();
}

export function isRoomStatEvent(roomId: string, event: StorageEvent) {
  return event.key === null || event.key.startsWith(`takoyaki.room-stats:${roomId}:`);
}

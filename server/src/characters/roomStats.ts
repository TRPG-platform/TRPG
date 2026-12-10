import { ATTRIBUTE_KEYS, deriveSheet, normalizeRuleData, type AttributeKey } from '@takoyaki/shared';
import { parseCharacterInput } from './characterInput.js';

const STATUS = { HP: 'hp', MP: 'mp', SAN: 'san', '幸運': 'luck' } as const;
const ATTRIBUTES: readonly string[] = ATTRIBUTE_KEYS.filter((key) => key !== 'LUCK');

/** 將遊戲中的數值修改套用到角色原始資料；權限仍由呼叫端確認。 */
export function applyRoomStats(
  character: { name: string; occupation: string; tags: string[]; ruleData: unknown },
  changes: unknown,
  isGm: boolean,
) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new Error('數值格式不正確');
  const data = normalizeRuleData(character.ruleData);
  const entries = Object.entries(changes);
  if (entries.length === 0) throw new Error('沒有要修改的數值');
  for (const [key, value] of entries) {
    if (!Number.isSafeInteger(value)) throw new Error('數值必須為整數');
    if (Object.hasOwn(STATUS, key)) continue;
    if (!ATTRIBUTES.includes(key)) throw new Error('包含不支援的數值');
    if (!isGm) throw new Error('玩家只能修改目前狀態');
    if ((value as number) < 1 || (value as number) > 99) throw new Error('角色屬性需介於 1 到 99');
    const attribute = data.attributes[key as AttributeKey];
    attribute.adjustment = (value as number) - attribute.initial;
  }
  const derived = deriveSheet(data, character.occupation);
  for (const [key, value] of entries) {
    if (!Object.hasOwn(STATUS, key)) continue;
    const field = STATUS[key as keyof typeof STATUS];
    if ((value as number) < 0 || (value as number) > derived.maximums[field]) throw new Error(`${key} 超出允許範圍`);
    data.status[field] = value as number;
  }
  const input = parseCharacterInput({ name: character.name, occupation: character.occupation, tags: character.tags, ruleData: data });
  return input.ruleData;
}

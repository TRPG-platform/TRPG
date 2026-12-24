import { deriveSheet, normalizeRuleData, type CharacterSummary } from '@takoyaki/shared';
import type { Character } from '../generated/prisma/client.js';

/** 按角色卡規格提供同房玩家可讀的摘要，避免回傳完整背景。 */
export function toCharacterSummary(row: Pick<Character, 'id' | 'name' | 'occupation' | 'portraitUrl' | 'ruleData'>): CharacterSummary {
  const data = normalizeRuleData(row.ruleData);
  const sheet = deriveSheet(data, row.occupation);
  const text = data.identity.appearance.trim() || data.backstory.story.trim();
  return {
    id: row.id, name: row.name, occupation: row.occupation, portraitUrl: row.portraitUrl,
    hp: { current: data.status.hp, max: sheet.maximums.hp },
    san: { current: data.status.san, max: sheet.maximums.san },
    excerpt: [...text].slice(0, 200).join(''),
  };
}

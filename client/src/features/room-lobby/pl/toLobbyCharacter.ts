import { deriveSheet, normalizeRuleData, type Character } from '@takoyaki/shared';
import type { LobbyCharacter } from '../../../data/roomLobby';

/** 角色卡轉成大廳用的角色摘要（HP／SAN 上限由規則模組計算）。 */
export function toLobbyCharacter(character: Character): LobbyCharacter {
  const data = normalizeRuleData(character.ruleData);
  const { maximums } = deriveSheet(data, character.occupation);
  return {
    id: character.id,
    name: character.name,
    occupation: character.occupation,
    portraitUrl: character.portraitUrl,
    hp: data.status.hp,
    hpMax: maximums.hp,
    san: data.status.san,
    sanMax: maximums.san,
    summary: data.backstory.intro || data.backstory.story,
  };
}

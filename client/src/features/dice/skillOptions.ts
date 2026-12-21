import { ALL_SKILLS, type DerivedSheet, type SkillInput } from '@takoyaki/shared';

/** 技能判定選單的一個選項：[顯示名稱, 成功率, 技能 id]。 */
export type SkillOption = readonly [name: string, target: number, id: string];

/**
 * 技能判定選單的選項。
 * 有職業、興趣或成長點數的技能排前面，其餘技能照規則順序列在後面（仍可用基礎值擲骰）。
 * 自訂技能（其他語言、美術工藝……）有填名稱時，顯示玩家填的名稱。
 */
export function skillOptions(
  sheet: DerivedSheet,
  inputs: readonly SkillInput[] = [],
): SkillOption[] {
  const customNames = new Map(inputs.map((input) => [input.id, input.customName?.trim()]));
  const trained: SkillOption[] = [];
  const untrained: SkillOption[] = [];
  for (const skill of ALL_SKILLS) {
    const value = sheet.skills[skill.id];
    const name = (skill.custom && customNames.get(skill.id)) || skill.name;
    (value?.trained ? trained : untrained).push([name, value?.final ?? 0, skill.id]);
  }
  return [...trained, ...untrained];
}

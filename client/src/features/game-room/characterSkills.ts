import { ALL_SKILLS, type DerivedSheet, type PercentileRuleData } from '@takoyaki/shared';

/**
 * 遊戲房角色欄的技能列：[顯示名稱, 最終值, 技能 id]，照規則模組的順序。
 * 自訂列（其他、其他語言……）：填了項目名稱或有加點才列出，名稱寫成「其他語言（法文）」，
 * 加了點沒填名稱寫「（未填）」；兩個都沒有就是空格，不列出。母語每個角色都有，一定列出。
 * 技能 id 給角色欄分類用（名稱加了自訂文字就對不到分類）。
 */
export function characterSkillRows(data: PercentileRuleData, sheet: DerivedSheet) {
  return ALL_SKILLS.flatMap((skill) => {
    const value = sheet.skills[skill.id];
    const customName = data.skills.find((input) => input.id === skill.id)?.customName?.trim();
    if (!skill.custom) return [[skill.name, value.final, skill.id] as const];
    if (!customName && !value.trained && skill.id !== 'native-language') return [];
    const label = customName
      ? `${skill.name}（${customName}）`
      : value.trained
        ? `${skill.name}（未填）`
        : skill.name;
    return [[label, value.final, skill.id] as const];
  });
}

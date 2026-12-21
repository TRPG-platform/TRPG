import {
  ALL_SKILLS,
  ATTRIBUTE_KEYS,
  type DerivedSheet,
  type PercentileRuleData,
  type SkillInput,
} from '@takoyaki/shared';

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

/** 屬性的中文名稱；代號和伺服器技能檢定用的一樣（ATTRIBUTE_KEYS）。 */
const ATTRIBUTE_NAMES: Record<string, string> = {
  STR: '力量',
  CON: '體質',
  DEX: '敏捷',
  APP: '外貌',
  POW: '意志',
  INT: '智力',
  SIZ: '體型',
  EDU: '教育',
  LUCK: '幸運',
  SAN: '理智',
};

/**
 * 屬性判定可以選的屬性：[中文名稱, 目前值, 屬性代號]，最後一個是理智（SAN）。
 * 幸運、理智用角色目前的值（不是上限）。代號和伺服器技能檢定用的一樣。
 */
export function attributeOptions(sheet: DerivedSheet, data: PercentileRuleData): SkillOption[] {
  return [
    ...ATTRIBUTE_KEYS.map((key): SkillOption => [
      ATTRIBUTE_NAMES[key] ?? key,
      key === 'LUCK' ? data.status.luck : sheet.attributes[key].current,
      key,
    ]),
    [ATTRIBUTE_NAMES.SAN, data.status.san, 'SAN'],
  ];
}

/** 常見的另一種寫法 → 規則裡的技能名稱。 */
const SKILL_ALIASES: Record<string, string> = { 偵查: '偵察' };

/** 比對名稱時忽略前後空白、開頭的＊和英文大小寫。 */
const normalize = (name: string) => {
  const trimmed = name
    .trim()
    .replace(/^[＊*]\s*/, '')
    .toLowerCase();
  return SKILL_ALIASES[trimmed] ?? trimmed;
};

/**
 * 解析指令擲骰的技能判定「CC 技能名稱」，成功率一律從角色卡帶入。
 * 不是 CC 指令時回傳 null；是 CC 指令但找不到技能時丟錯誤。
 * 同名技能（例如好幾個沒填名稱的「其他語言」）取選單上的第一個，也就是有點數的優先。
 */
export function findCommandCheck(
  command: string,
  skills: readonly (readonly [string, number, string?])[],
  attributes: readonly SkillOption[] = [],
): { name: string; target: number; id?: string } | null {
  const match = /^cc(?:\s+(.*))?$/i.exec(command.trim());
  if (!match) return null;
  const query = match[1]?.trim() ?? '';
  if (!query || /^\d/.test(query)) throw new Error('請輸入技能名稱，例如 CC 偵察。');
  if (!skills.length && !attributes.length) throw new Error('沒有角色可以判定技能。');
  const wanted = normalize(query);
  const skill = skills.find(([name]) => normalize(name) === wanted);
  if (skill) return { name: skill[0], target: skill[1], id: skill[2] };
  const attribute = attributes.find(
    ([name, , key]) => normalize(name) === wanted || key.toLowerCase() === wanted,
  );
  if (attribute) return { name: attribute[0], target: attribute[1], id: attribute[2] };
  throw new Error(`角色卡上找不到「${query}」這個技能或屬性。`);
}

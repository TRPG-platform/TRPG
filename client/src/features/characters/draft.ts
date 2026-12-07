import {
  createBlankRuleData,
  normalizeRuleData,
  type Character,
  type PercentileRuleData,
  type SkillInput,
} from '@takoyaki/shared';
import type { CharacterChanges, CharacterInput } from '../../data/characters';

/** 新角色的預設名字。 */
export const DEFAULT_CHARACTER_NAME = '未命名調查員';

/** 編輯中的角色：通用欄位＋整理好的規則資料。 */
export interface Draft {
  /** 還沒按「確定新增」的新角色是空字串。 */
  id: string;
  name: string;
  occupation: string;
  /** 畫面上顯示的肖像；選了新圖還沒上傳時是預覽用的網址。 */
  portraitUrl: string | null;
  /** 選好、還沒上傳的肖像；按確定存好整張卡後才上傳。 */
  portraitImage: Blob | null;
  tags: string[];
  data: PercentileRuleData;
}

/** 用「修改草稿」的函式更新，例如 update((d) => { d.name = '新名字'; })。 */
export type UpdateDraft = (recipe: (draft: Draft) => void) => void;

export function toDraft(character: Character): Draft {
  return {
    id: character.id,
    name: character.name,
    occupation: character.occupation,
    portraitUrl: character.portraitUrl,
    portraitImage: null,
    tags: character.tags,
    data: normalizeRuleData(character.ruleData),
  };
}

/** 「點此新增調查員檔案」開啟的空白角色，按確定新增前不會存到伺服器。 */
export function blankDraft(): Draft {
  return {
    id: '',
    name: DEFAULT_CHARACTER_NAME,
    occupation: '',
    portraitUrl: null,
    portraitImage: null,
    tags: [],
    data: createBlankRuleData(),
  };
}

/** 存檔時送出的整張卡。肖像只在被移除時送 null，換新的另外上傳。 */
export function toInput(draft: Draft): CharacterInput {
  return {
    name: draft.name,
    occupation: draft.occupation,
    tags: draft.tags,
    ruleData: draft.data as unknown as Record<string, unknown>,
    ...(draft.portraitUrl === null ? { portraitUrl: null } : {}),
  };
}

export function toChanges(draft: Draft): CharacterChanges {
  return {
    name: draft.name,
    occupation: draft.occupation,
    portraitUrl: draft.portraitUrl,
    tags: draft.tags,
    ruleData: draft.data as unknown as Record<string, unknown>,
  };
}

const emptySkill = (id: string): SkillInput => ({
  id,
  occupation: 0,
  interest: 0,
  growth: 0,
  usedThisSession: false,
});

export function findSkill(data: PercentileRuleData, id: string): SkillInput {
  return data.skills.find((skill) => skill.id === id) ?? emptySkill(id);
}

/** 修改某個技能的輸入；還沒有這列時新增一列。 */
export function patchSkill(draft: Draft, id: string, patch: Partial<Omit<SkillInput, 'id'>>) {
  const existing = draft.data.skills.find((skill) => skill.id === id);
  if (existing) Object.assign(existing, patch);
  else draft.data.skills.push({ ...emptySkill(id), ...patch });
}

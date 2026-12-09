import {
  ATTRIBUTE_KEYS,
  clampStatus,
  deriveSheet,
  normalizeRuleData,
  type DerivedSheet,
  type PercentileRuleData,
} from '@takoyaki/shared';

// 角色卡存檔前的檢查與整理（character-card、percentile-rules）。
// 前端只送原始輸入；這裡整理格式、檢查規則，衍生數值由 deriveSheet 計算，不存進資料庫。

export const DEFAULT_CHARACTER_NAME = '未命名調查員';
export const RULE_SYSTEM = 'CoC 7e';

const MAX_NAME_LENGTH = 50;
const MAX_OCCUPATION_LENGTH = 50;
const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 30;

/** 存檔被拒：回 400，附上欄位與訊息（例如 職業點數超出上限）。 */
export class CharacterInputError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

/** 整理好、可以寫進資料庫的角色卡內容。 */
export interface CharacterInput {
  name: string;
  occupation: string;
  tags: string[];
  /** 只有原始輸入；版本號另外存在 data_version，這裡不留 version。 */
  ruleData: Omit<PercentileRuleData, 'version'>;
}

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function readText(body: Loose, field: string, maxLength: number, fallback = ''): string {
  const value = body[field];
  if (value === undefined) return fallback;
  if (typeof value !== 'string') throw new CharacterInputError(field, '格式不正確');
  const text = value.trim();
  if (text.length > maxLength) {
    throw new CharacterInputError(field, `最多 ${maxLength} 個字`);
  }
  return text;
}

function readTags(body: Loose): string[] {
  const value = body.tags;
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((tag) => typeof tag !== 'string')) {
    throw new CharacterInputError('tags', '格式不正確');
  }
  const tags = [...new Set((value as string[]).map((tag) => tag.trim()).filter(Boolean))];
  if (tags.length > MAX_TAGS) throw new CharacterInputError('tags', `最多 ${MAX_TAGS} 個標籤`);
  if (tags.some((tag) => tag.length > MAX_TAG_LENGTH)) {
    throw new CharacterInputError('tags', `每個標籤最多 ${MAX_TAG_LENGTH} 個字`);
  }
  return tags;
}

/** 檢查 percentile-rules 的規則；不符合就丟 CharacterInputError。 */
function checkRules(data: PercentileRuleData, occupation: string): DerivedSheet {
  const sheet = deriveSheet(data, occupation);
  for (const key of ATTRIBUTE_KEYS) {
    if (sheet.attributes[key].outOfRange) {
      throw new CharacterInputError(`attributes.${key}`, '屬性值需介於 1 到 99');
    }
  }
  if (sheet.occupationPoints.over) {
    throw new CharacterInputError('occupationPoints', '職業點數超出上限');
  }
  if (sheet.interestPoints.over) {
    throw new CharacterInputError('interestPoints', '興趣點數超出上限');
  }
  if (sheet.build === null) {
    throw new CharacterInputError('attributes', '數值超出支援範圍');
  }
  return sheet;
}

/**
 * 把請求內容整理成可以存檔的角色卡：
 * 文字去掉前後空白、ruleData 缺的欄位補預設值，目前 HP／MP／SAN／LUCK 夾在 0 到上限之間。
 */
export function parseCharacterInput(body: unknown): CharacterInput {
  if (!isObject(body)) throw new CharacterInputError('body', '格式不正確');

  const name = readText(body, 'name', MAX_NAME_LENGTH) || DEFAULT_CHARACTER_NAME;
  const occupation = readText(body, 'occupation', MAX_OCCUPATION_LENGTH);
  const tags = readTags(body);
  if (body.ruleData !== undefined && !isObject(body.ruleData)) {
    throw new CharacterInputError('ruleData', '格式不正確');
  }

  const data = normalizeRuleData(body.ruleData);
  const sheet = checkRules(data, occupation);
  data.status.hp = clampStatus(data.status.hp, sheet.maximums.hp);
  data.status.mp = clampStatus(data.status.mp, sheet.maximums.mp);
  data.status.san = clampStatus(data.status.san, sheet.maximums.san);
  data.status.luck = clampStatus(data.status.luck, sheet.maximums.luck);

  const ruleData: Partial<PercentileRuleData> = { ...data };
  delete ruleData.version;
  return { name, occupation, tags, ruleData: ruleData as CharacterInput['ruleData'] };
}

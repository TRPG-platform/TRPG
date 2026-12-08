import type { Character } from './models.js';
import type { DerivedSheet } from './rules/percentile/calc.js';

// 角色卡 API 的回傳型別（character-card；2026-12-05 決定的介面）。
// 前端 client/src/data/ 和後端 server/src/characters/ 共用。

/** GET /api/v1/characters：列表用的摘要，不含 ruleData，打開編輯器時再讀整張卡。 */
export type CharacterListItem = Pick<
  Character,
  'id' | 'name' | 'occupation' | 'portraitUrl' | 'tags' | 'updatedAt'
>;

/** GET、POST、PUT /api/v1/characters/:id：存的原始輸入＋伺服器算好的衍生數值。 */
export interface CharacterDetail extends Character {
  derived: DerivedSheet;
}

/** GET /api/v1/characters/:id/summary：房間用的唯讀摘要（character-sheet「Read-only character summary」）。 */
export interface CharacterSummary {
  id: string;
  name: string;
  occupation: string;
  portraitUrl: string | null;
  hp: { current: number; max: number };
  san: { current: number; max: number };
  /** 外表或背景故事的前 200 字。 */
  excerpt: string;
}

/** 角色卡 API 的錯誤：400 會附上欄位（例如 occupationPoints）；409 會附上最新的整張卡。 */
export interface CharacterApiError {
  message: string;
  field?: string;
  character?: CharacterDetail;
}

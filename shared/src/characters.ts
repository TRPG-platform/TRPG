import type { Character } from './models.js';
import type { DerivedSheet } from './rules/percentile/calc.js';

// 角色卡 API 的回傳型別（character-card；2026-12-05 決定的介面）。
// 前端 client/src/data/ 和後端 server/src/characters/ 共用。

/** 角色使用中（character-sheet「Character in use」）：被選在等待中或遊戲中的房間。 */
export interface CharacterInUse {
  /** 正在使用這個角色的房間房號；沒有使用中就是 null。使用中時角色卡頁唯讀，存檔回 409。 */
  inUseRoomCode: string | null;
}

/** GET /api/v1/characters：列表用的摘要，不含 ruleData，打開編輯器時再讀整張卡。 */
export type CharacterListItem = Pick<
  Character,
  'id' | 'name' | 'occupation' | 'portraitUrl' | 'tags' | 'updatedAt'
> &
  CharacterInUse;

/** GET、POST、PUT /api/v1/characters/:id：存的原始輸入＋伺服器算好的衍生數值。 */
export interface CharacterDetail extends Character, CharacterInUse {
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

// ============================================================
// API 回傳的型別
// 正式專案要放在 shared/（前後端共用）。
// ⚠️ 和 shared/src/models.ts 現有的 Message 不同（channel 種類、recipientId 單一收件人），
//    改 shared 前要先問組員。
// ============================================================

import type { ImagePosition } from '@takoyaki/shared';

// id 都是 UUID 字串；roomId 是房間的 UUID（網址上用的是房號）

export interface Message {
  id: string;
  roomId: string;
  senderId: string;
  /** main = 主要頻道、ooc = 場外、whisper = 私訊 */
  channel: 'main' | 'ooc' | 'whisper' | 'clue';
  /** 私訊的收件人；主要頻道和場外是 null */
  recipientId: string | null;
  speakerNpcId: string | null;
  speakerName: string | null;
  /** 發言 NPC 的圖片要露出哪一部分；GM 沒調整過時沒有這個欄位 */
  speakerImagePosition?: ImagePosition;
  body: string;
  /** 有沒有附圖；圖片從 GET /messages/:id/image 讀取（已刪除的訊息是 false） */
  hasImage: boolean;
  createdAt: string;
  editedAt: string | null;
  deleted: boolean;
}

/** 私訊分頁的一個對話（依對象分開） */
export interface WhisperThread {
  /** 對話的兩個人的 UUID，依字母排序 */
  participantIds: [string, string];
  lastMessage: Message;
}

/**
 * 擲骰紀錄的一筆（一般擲骰和技能檢定）。
 * 別人的暗骰：除了 id、roomId、rollerId、isHidden、createdAt，其他全部是 null（伺服器根本不送結果）。
 */
export interface DiceRoll {
  id: string;
  roomId: string;
  /** 擲骰者的 id；名字由前端對照房間成員顯示 */
  rollerId: string;
  isHidden: boolean;
  /** free = 一般擲骰、skill = 技能檢定 */
  purpose: 'free' | 'skill' | 'sanity' | null;
  expression: string | null;
  diceValues: number[] | null;
  keptValues: number[] | null;
  total: number | null;
  /** 以下是技能檢定才有的；一般擲骰是 null（bonusDice 是 0） */
  characterId: string | null;
  /** 技能 id（例如 spot-hidden）或屬性（例如 INT） */
  skillId: string | null;
  /** 技能或屬性的名稱（擲的當下抄一份），例如 偵察 */
  skillName: string | null;
  /** 角色卡上原本的技能值 */
  target: number | null;
  difficulty: 'normal' | 'hard' | 'extreme' | null;
  bonusDice: number | null;
  /** 通用等級：前端只用它決定綠色或紅色 */
  resultLevel: 'best' | 'positive' | 'negative' | 'worst' | null;
  /** 顯示文字，例如 困難成功 */
  resultLabel: string | null;
  /** 有沒有達到難度要求 */
  isPassed: boolean | null;
  /**
   * 擲骰細節，畫面顯示用：
   *   一般擲骰 { terms: [...] }：算式每一段的骰子種類和點數
   *   技能檢定 { percentile: { tens, units } }：十位數（獎懲骰幾顆就多幾個）、個位數
   */
  detail: unknown;
  createdAt: string;
}

export interface Scene {
  backgroundAssetId: string | null;
  caption: string;
  shownPortraitIds: string[];
  shownPropId: string | null;
}

export interface Note {
  content: string;
  updatedAt: string | null;
}

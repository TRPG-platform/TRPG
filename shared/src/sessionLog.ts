// 團錄匯出（docs/spectra/changes/session-log-export/，#226）
// `GET /api/v1/rooms/:roomCode/session-log` 的回傳。內容由後端依匯出者的權限過濾，只帶顯示名稱，不帶使用者 id。

/** 預設不放進團錄、要自己勾選的內容：場外、自己的私訊、自己的備忘錄 */
export type SessionLogInclude = 'ooc' | 'whisper' | 'note';

export interface SessionLogMember {
  role: 'gm' | 'pl';
  displayName: string;
  /** GM 和沒有選角色的玩家，以下四個欄位是 null；數值是匯出時的數值 */
  characterName: string | null;
  occupation: string | null;
  hp: { current: number; max: number } | null;
  san: { current: number; max: number } | null;
}

export interface SessionLogMessage {
  kind: 'message';
  channel: 'main' | 'clue' | 'ooc' | 'whisper';
  speakerName: string;
  isNpc: boolean;
  /** 只有私訊才有 */
  recipientName: string | null;
  body: string;
  hasImage: boolean;
  isEdited: boolean;
  createdAt: string;
}

export interface SessionLogRollResult {
  expression: string;
  diceValues: number[];
  total: number;
  /** 以下是技能檢定才有的；一般擲骰是 null（bonusDice 是 0） */
  skillName: string | null;
  target: number | null;
  difficulty: 'normal' | 'hard' | 'extreme' | null;
  bonusDice: number;
  resultLabel: string | null;
}

export interface SessionLogRoll {
  kind: 'roll';
  rollerName: string;
  isHidden: boolean;
  /** 看不到的暗骰是 null */
  result: SessionLogRollResult | null;
  createdAt: string;
}

export type SessionLogEntry = SessionLogMessage | SessionLogRoll;

export interface SessionLog {
  roomCode: string;
  /** 劇本已刪除或沒有名稱時是 null */
  scriptTitle: string | null;
  ruleSystem: string;
  exportedAt: string;
  members: SessionLogMember[];
  /** 由舊到新 */
  entries: SessionLogEntry[];
  /** 沒有勾選備忘錄時是 null */
  note: string | null;
}

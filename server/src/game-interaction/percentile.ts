// ============================================================
// 規則模組：CoC 7e 的技能檢定（規格 dice-and-checks / percentile-checks）
// - 擲 1d100，獎勵骰、懲罰骰多擲十位數
// - 成功等級照規格的表判斷，回傳通用等級（best／positive／negative／worst）＋中文顯示文字
// - 判定難度（普通／困難／極限）：2026-12-07 第五組決定要做，規格還沒寫，要補進 percentile-checks
//
// 設計文件規定「核心程式不出現大成功等規則名詞」，所以這些規則放在這裡，不放在 dice.ts。
// 都是純函式，之後要搬到 shared/，前端假資料也能共用。
// ============================================================
import {
  DiceError,
  parseExpression,
  rollExpression,
  type RandomSource,
  type TermResult,
} from './dice.js';

export type Difficulty = 'normal' | 'hard' | 'extreme';
export const DIFFICULTIES: readonly Difficulty[] = ['normal', 'hard', 'extreme'];

export type ResultLevel = 'best' | 'positive' | 'negative' | 'worst';

/** 由低到高的成功等級；比大小用來判斷「有沒有達到難度要求」 */
const LABELS = ['大失敗', '失敗', '成功', '困難成功', '極限成功', '大成功'] as const;
export type ResultLabel = (typeof LABELS)[number];

/** 每種難度至少要擲到的等級 */
const REQUIRED: Record<Difficulty, ResultLabel> = {
  normal: '成功',
  hard: '困難成功',
  extreme: '極限成功',
};

export const MAX_BONUS_DICE = 2;

// 用 type（不是 interface），才能直接存進 Prisma 的 Json 欄位
export type PercentileRoll = {
  /** 擲出的十位數（0–9），獎懲骰幾顆就多幾個 */
  tens: number[];
  /** 擲出的個位數（0–9），只有一顆 */
  units: number;
  /** 每個十位數配上個位數得到的 d100 點數（00 + 0 = 100） */
  candidates: number[];
  /** 最後採用的點數：獎勵骰取最小、懲罰骰取最大 */
  used: number;
};

/**
 * 擲 1d100。bonusDice：正數 = 獎勵骰幾顆、負數 = 懲罰骰幾顆，最多 2 顆。
 * 先擲十位數、再擲個位數。
 */
export function rollPercentile(random: RandomSource, bonusDice = 0): PercentileRoll {
  if (!Number.isInteger(bonusDice) || Math.abs(bonusDice) > MAX_BONUS_DICE) {
    throw new DiceError(`獎勵骰或懲罰骰最多 ${MAX_BONUS_DICE} 顆`);
  }
  const digit = () => random(10) % 10; // d10 的 10 當成 0
  const tens = Array.from({ length: Math.abs(bonusDice) + 1 }, digit);
  const units = digit();
  const candidates = tens.map((t) => t * 10 + units || 100);
  const used = bonusDice >= 0 ? Math.min(...candidates) : Math.max(...candidates);
  return { tens, units, candidates, used };
}

/** 技能檢定的成功等級。target 是角色卡上原本的技能值（不是除過難度的值） */
export function judgeSkill(
  target: number,
  roll: number,
): { level: ResultLevel; label: ResultLabel } {
  if (roll === 1) return { level: 'best', label: '大成功' };
  if ((roll >= 96 && target < 50) || roll === 100) return { level: 'worst', label: '大失敗' };
  if (roll <= Math.floor(target / 5)) return { level: 'positive', label: '極限成功' };
  if (roll <= Math.floor(target / 2)) return { level: 'positive', label: '困難成功' };
  if (roll <= target) return { level: 'positive', label: '成功' };
  return { level: 'negative', label: '失敗' };
}

/**
 * 有沒有過：成功等級有沒有達到難度要求。
 * 普通要「成功」以上、困難要「困難成功」以上、極限要「極限成功」以上；
 * 大成功一定過、大失敗一定沒過。
 */
export function passesDifficulty(label: ResultLabel, difficulty: Difficulty): boolean {
  return LABELS.indexOf(label) >= LABELS.indexOf(REQUIRED[difficulty]);
}

/**
 * 理智檢定（percentile-checks「Sanity check」）：擲出 ≤ 目前 SAN 成功，否則失敗；100 一定失敗。
 * 沒有困難、極限等級，也沒有大成功、大失敗。
 */
export function judgeSanity(san: number, roll: number): { level: ResultLevel; label: ResultLabel } {
  return roll <= san && roll !== 100
    ? { level: 'positive', label: '成功' }
    : { level: 'negative', label: '失敗' };
}

// 用 type（不是 interface），才能直接存進 Prisma 的 Json 欄位
export type CheckAdjustment = {
  /** 成功時的調整值算式，例如 1 */
  success: string;
  /** 失敗時的調整值算式，例如 1d6 */
  failure: string;
  /** 這次擲的是哪一個 */
  expression: string;
  total: number;
  terms: TermResult[];
};

const isZero = (expression: string) => expression.replace(/\s+/g, '') === '0';

/**
 * 判定的調整值：成功擲 success、失敗擲 failure（例如理智檢定的 1/1d6）。
 * 兩個算式都要合法（沒擲到的那個也檢查）；兩個都是 0 時不擲，回傳 null。
 * 只擲出數值，不會改角色卡（SAN 損失暫緩，由 GM 口頭告知，2026-12-10）。
 */
export function rollAdjustment(
  success: string,
  failure: string,
  passed: boolean,
  random: RandomSource,
): CheckAdjustment | null {
  parseExpression(success);
  parseExpression(failure);
  if (isZero(success) && isZero(failure)) return null;
  const expression = (passed ? success : failure).trim();
  const outcome = rollExpression(expression, random);
  return {
    success: success.trim(),
    failure: failure.trim(),
    expression,
    total: outcome.total,
    terms: outcome.terms,
  };
}

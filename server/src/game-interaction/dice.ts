// ============================================================
// 擲骰核心（規格 dice-and-checks / dice-roller）
// - 算式：NdM、khK / klK、整數常數，用 + 或 − 連接；不分大小寫、忽略空白
// - 亂數來源可以「注入」：正式用 crypto.randomInt，測試用固定數字
// 規格寫這段是純函式、要放在 shared/，前端假資料也能共用。
// ============================================================
import { randomInt } from 'node:crypto';

/** 亂數來源：回傳 1 ~ sides 的整數 */
export type RandomSource = (sides: number) => number;

/** 正式環境：密碼學安全的亂數 */
export const secureRandom: RandomSource = (sides) => randomInt(1, sides + 1);

/** 測試用：依序吐出指定的數字（固定結果） */
export function fixedRandom(values: number[]): RandomSource {
  let i = 0;
  return () => {
    if (i >= values.length) throw new Error('fixedRandom 的數字用完了');
    return values[i++];
  };
}

type Term =
  | {
      kind: 'dice';
      sign: 1 | -1;
      count: number;
      sides: number;
      keep: { mode: 'h' | 'l'; count: number } | null;
    }
  | { kind: 'const'; sign: 1 | -1; value: number };

export class DiceError extends Error {}

const MAX_DICE = 200;
const MAX_EXPRESSION_LENGTH = 80;
const MIN_SIDES = 2;
const MAX_SIDES = 1000;
/** 常數上限：資料庫的 total 是 Int（最大約 21 億），不設上限的話 1d6+3000000000 會存不進去變成 500 */
const MAX_CONSTANT = 9999;

export function parseExpression(input: string): Term[] {
  const text = input.replace(/\s+/g, '').toLowerCase();
  if (text === '') throw new DiceError('算式格式錯誤');
  if (text.length > MAX_EXPRESSION_LENGTH) throw new DiceError(`算式最多 ${MAX_EXPRESSION_LENGTH} 個字元`);

  // 一段一段讀：可選的 +/-，接著是「骰子」或「整數」
  const termPattern = /([+-]?)(?:(\d*)d(\d+)(?:k([hl])(\d+))?|(\d+))/y;
  const terms: Term[] = [];
  let index = 0;
  let totalDice = 0;

  while (index < text.length) {
    termPattern.lastIndex = index;
    const m = termPattern.exec(text);
    // 第一段不能有正負號，後面每段一定要有
    if (!m || (terms.length === 0 && m[1] !== '') || (terms.length > 0 && m[1] === '')) {
      throw new DiceError('算式格式錯誤');
    }
    const sign = m[1] === '-' ? -1 : 1;

    if (m[6] !== undefined) {
      const value = Number(m[6]);
      if (value > MAX_CONSTANT) throw new DiceError(`常數最大是 ${MAX_CONSTANT}`);
      terms.push({ kind: 'const', sign, value });
    } else {
      const count = m[2] === '' ? 1 : Number(m[2]);
      const sides = Number(m[3]);
      if (count < 1) throw new DiceError('算式格式錯誤');
      totalDice += count;
      if (totalDice > MAX_DICE) throw new DiceError(`單次最多擲 ${MAX_DICE} 顆骰子`);
      if (sides < MIN_SIDES || sides > MAX_SIDES) {
        throw new DiceError(`骰子面數需介於 ${MIN_SIDES} 到 ${MAX_SIDES}`);
      }
      let keep: { mode: 'h' | 'l'; count: number } | null = null;
      if (m[4]) {
        const keepCount = Number(m[5]);
        if (keepCount < 1) throw new DiceError('算式格式錯誤');
        if (keepCount > count) throw new DiceError('保留數量不能超過骰子數');
        keep = { mode: m[4] as 'h' | 'l', count: keepCount };
      }
      terms.push({ kind: 'dice', sign, count, sides, keep });
    }
    index = termPattern.lastIndex;
  }
  return terms;
}

/** 算式裡的一段擲完之後的結果，存在 dice_rolls.detail.terms，讓畫面分得出哪顆是哪種骰子 */
export type TermResult =
  | {
      type: 'dice';
      /** 1 = 加、-1 = 減 */
      sign: 1 | -1;
      count: number;
      sides: number;
      keep: { mode: 'h' | 'l'; count: number } | null;
      /** 這一段每顆骰子的點數（擲出來的順序） */
      values: number[];
      /** 這一段保留下來算分的點數 */
      kept: number[];
    }
  | { type: 'const'; sign: 1 | -1; value: number };

export interface RollOutcome {
  /** 所有骰子的點數接在一起 */
  diceValues: number[];
  /** 所有保留的點數接在一起 */
  keptValues: number[];
  total: number;
  /** 每一段分開的結果 */
  terms: TermResult[];
}

export function rollExpression(input: string, random: RandomSource): RollOutcome {
  const terms = parseExpression(input);
  const results: TermResult[] = [];
  const diceValues: number[] = [];
  const keptValues: number[] = [];
  let total = 0;

  for (const term of terms) {
    if (term.kind === 'const') {
      results.push({ type: 'const', sign: term.sign, value: term.value });
      total += term.sign * term.value;
      continue;
    }
    const rolled = Array.from({ length: term.count }, () => random(term.sides));
    let kept = rolled;
    if (term.keep) {
      const sorted = [...rolled].sort((a, b) => (term.keep!.mode === 'h' ? b - a : a - b));
      kept = sorted.slice(0, term.keep.count);
    }
    results.push({
      type: 'dice',
      sign: term.sign,
      count: term.count,
      sides: term.sides,
      keep: term.keep,
      values: rolled,
      kept,
    });
    diceValues.push(...rolled);
    keptValues.push(...kept);
    total += term.sign * kept.reduce((sum, v) => sum + v, 0);
  }
  return { diceValues, keptValues, total, terms: results };
}

import { rollPreviewDice } from './previewDice';

/** 判定的調整值：成功擲 success、失敗擲 failure（例如理智檢定的 1/1D6），這次擲了哪一個、得到多少。 */
export interface CheckAdjustment {
  success: string;
  failure: string;
  expression: string;
  total: number;
}

/** 這次判定的種類：技能、屬性或理智（SAN）。 */
export type CheckKind = 'skill' | 'attribute' | 'sanity';

/** SAN 一次損失 5 點以上時要提醒（percentile-checks「Sanity check」）。 */
export const TEMPORARY_INSANITY_HINT = '需進行 INT 檢定判定是否陷入暫時性瘋狂';

export const isZeroAdjustment = (expression: string) => expression.replace(/\s+/g, '') === '0';

/** 例如「SAN 損失 1D6 → 4」「調整值 1 → 1」。 */
export function adjustmentText(adjustment: CheckAdjustment, kind: CheckKind | undefined) {
  const label = kind === 'sanity' ? 'SAN 損失' : '調整值';
  const hint = kind === 'sanity' && adjustment.total >= 5 ? ` · ${TEMPORARY_INSANITY_HINT}` : '';
  return `${label} ${adjustment.expression.toUpperCase()} → ${adjustment.total}${hint}`;
}

/** 伺服器存在擲骰紀錄 detail.adjustment 的調整值；格式不對或沒有就回傳 null。 */
export function readAdjustment(detail: unknown): CheckAdjustment | null {
  const value = (detail as { adjustment?: Partial<CheckAdjustment> } | null)?.adjustment;
  if (
    !value ||
    typeof value.success !== 'string' ||
    typeof value.failure !== 'string' ||
    typeof value.expression !== 'string' ||
    typeof value.total !== 'number'
  ) {
    return null;
  }
  return {
    success: value.success,
    failure: value.failure,
    expression: value.expression,
    total: value.total,
  };
}

/** 本機（不連伺服器）擲調整值：純數字直接用，其餘當骰子算式擲。 */
function rollLocal(expression: string) {
  const text = expression.trim();
  if (/^\d+$/.test(text)) return Number(text);
  if (!text) throw new Error('調整值請填 0、數字或骰子算式，例如 1D6。');
  try {
    return rollPreviewDice(text);
  } catch (error) {
    throw new Error(`調整值：${error instanceof Error ? error.message : '算式格式錯誤'}`);
  }
}

/**
 * 本機判定的調整值：兩個算式都先檢查（沒擲到的那個也要合法），兩個都是 0 時不擲。
 * 只擲出數值，不會改角色卡。
 */
export function rollLocalAdjustment(
  success: string,
  failure: string,
  passed: boolean,
): CheckAdjustment | null {
  rollLocal(success);
  rollLocal(failure);
  if (isZeroAdjustment(success) && isZeroAdjustment(failure)) return null;
  const expression = (passed ? success : failure).trim();
  return {
    success: success.trim(),
    failure: failure.trim(),
    expression,
    total: rollLocal(expression),
  };
}

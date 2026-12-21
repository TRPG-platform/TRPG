import type { RoomDiceDisplay, RoomSkillCheckResult } from '../../data/roomDice';
import type { DiceRoll } from './DiceTool';
import { adjustmentText, readAdjustment, type CheckKind } from './checkAdjustment';

/** 動畫尚未結束時，暫時不把本次擲骰加進自己的歷史紀錄。 */
export function visibleRollsDuringAnimation(rolls: RoomDiceDisplay[], userId: string, pending: boolean, previousIds: ReadonlySet<string>) {
  return pending ? rolls.filter((roll) => roll.rollerId !== userId || previousIds.has(roll.id)) : rolls;
}

/** 拆出重複次數；只解析格式，不在瀏覽器產生骰值。 */
export function parseRemoteCommand(command: string) {
  const input = command.trim();
  const repeated = /^(\d+)\s+(?=\d+\s*d)/i.exec(input);
  const rounds = repeated ? Number(repeated[1]) : 1;
  const expression = (repeated ? input.slice(repeated[0].length) : input).trim().toUpperCase();
  if (rounds < 1 || rounds > 50) throw new Error('擲骰次數需介於 1 到 50 次。');
  if (!/d/i.test(expression)) throw new Error('請輸入骰子算式，例如 1D100 或 2 3D6。');
  return { rounds, expression };
}

/**
 * 判定的種類：理智檢定是 skillId = SAN（後端存成 purpose skill）；
 * 屬性代號是大寫英文（例如 INT、LUCK），技能 id 是小寫。
 */
export function checkKindOf(roll: Pick<RoomDiceDisplay, 'purpose' | 'skillId'>): CheckKind {
  if (roll.purpose === 'sanity' || roll.skillId === 'SAN') return 'sanity';
  return roll.skillId && /^[A-Z]+$/.test(roll.skillId) ? 'attribute' : 'skill';
}

/** 擲骰紀錄上的調整值文字，例如「 · SAN 損失 1D6 → 4」；沒有調整值是空字串。 */
export function remoteAdjustmentText(roll: RoomDiceDisplay) {
  const adjustment = readAdjustment(roll.detail);
  return adjustment ? ` · ${adjustmentText(adjustment, checkKindOf(roll))}` : '';
}

export function toRemoteSkillRoll(roll: RoomSkillCheckResult): DiceRoll {
  const { id, total, skillName, target, resultLabel, isPassed, isHidden, difficulty } = roll;
  if (total === null || !skillName || target === null || !resultLabel || typeof isPassed !== 'boolean') {
    throw new Error('技能檢定結果格式不正確。');
  }
  const divisor = difficulty === 'extreme' ? 5 : difficulty === 'hard' ? 2 : 1;
  const threshold = Math.floor(target / divisor);
  const adjustment = readAdjustment(roll.detail) ?? undefined;
  return {
    id, value: total, label: 'D100', hidden: isHidden,
    detail: `${skillName} · 1D100 ≤ ${threshold} → ${total}${remoteAdjustmentText(roll)}`,
    dice: [{ faces: 100, value: total }],
    result: { label: resultLabel, name: skillName, target: threshold, success: isPassed, kind: checkKindOf(roll), adjustment },
  };
}

/** 將伺服器回傳的點數整理給既有骰子元件與動畫使用。 */
export function toRemoteDiceRoll(results: RoomDiceDisplay[], expression: string, hidden: boolean): DiceRoll {
  if (!results.length) throw new Error('沒有收到擲骰結果。');
  const rounds = results.map((item) => {
    const detail = item.detail as { terms?: Array<{ type?: string; sign?: number; sides?: number; values?: number[]; kept?: number[]; value?: number }> } | null;
    if (item.total === null || !Array.isArray(detail?.terms)) throw new Error('擲骰結果格式不正確。');
    const dice = detail.terms.flatMap((term) => term.type === 'dice' && typeof term.sides === 'number' && Array.isArray(term.values)
      ? term.values.map((value) => ({ faces: term.sides!, value })) : []);
    if (!dice.length) throw new Error('擲骰結果沒有骰子。');
    const breakdown = detail.terms.map((term, index) => {
      const sign = term.sign === -1 ? '− ' : index ? '+ ' : '';
      return `${sign}${term.type === 'dice' ? (term.kept ?? []).join(' + ') : `${term.value}（修正值）`}`;
    }).join(' ');
    return { value: item.total, dice, breakdown };
  });
  return {
    id: results[0].id, label: expression, value: rounds.length === 1 ? rounds[0].value : null,
    detail: `${expression} → ${rounds.map((round) => round.value).join('、')}`,
    dice: rounds.flatMap((round) => round.dice), breakdown: rounds[0].breakdown, rounds, hidden,
  };
}

/** 即時通知收到的擲骰（伺服器的 DiceRoll 檢視）：比 RoomDiceDisplay 多了用途和難度。 */
export interface SharedDicePayload extends RoomDiceDisplay {
  difficulty?: RoomSkillCheckResult['difficulty'] | null;
  isPassed?: boolean | null;
}

/**
 * 別人的公開擲骰 → 同步播放的動畫（dice-roller「Shared roll animation」）。
 * 一次多擲會收到好幾筆，同一個 batchId 的合成一段動畫；暗骰或格式不對就不播。
 */
export function toSharedRoll(rows: readonly SharedDicePayload[]): DiceRoll | null {
  const first = rows[0];
  if (!first || first.isHidden || first.total === null) return null;
  const batchOf = (row: SharedDicePayload) => (row.detail as { batchId?: unknown } | null)?.batchId ?? null;
  const indexOf = (row: SharedDicePayload) => (row.detail as { batchIndex?: number } | null)?.batchIndex ?? 0;
  try {
    if (first.purpose === 'skill' || first.purpose === 'sanity') {
      if (!first.difficulty || typeof first.isPassed !== 'boolean') return null;
      return toRemoteSkillRoll({ ...first, difficulty: first.difficulty, bonusDice: 0, isPassed: first.isPassed });
    }
    const batch = batchOf(first);
    const group = batch === null ? [first] : rows.filter((row) => batchOf(row) === batch);
    return toRemoteDiceRoll([...group].sort((a, b) => indexOf(a) - indexOf(b)), first.expression ?? '', false);
  } catch {
    return null;
  }
}

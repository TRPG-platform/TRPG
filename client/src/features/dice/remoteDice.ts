import type { RoomDiceDisplay, RoomSkillCheckResult } from '../../data/roomDice';
import type { DiceRoll } from './DiceTool';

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

export function toRemoteSkillRoll(roll: RoomSkillCheckResult): DiceRoll {
  const { id, total, skillName, target, resultLabel, isPassed, isHidden, difficulty } = roll;
  if (total === null || !skillName || target === null || !resultLabel || typeof isPassed !== 'boolean') {
    throw new Error('技能檢定結果格式不正確。');
  }
  const divisor = difficulty === 'extreme' ? 5 : difficulty === 'hard' ? 2 : 1;
  const threshold = Math.floor(target / divisor);
  return {
    id, value: total, label: 'D100', hidden: isHidden,
    detail: `${skillName} · 1D100 ≤ ${threshold} → ${total}`,
    dice: [{ faces: 100, value: total }],
    result: { label: resultLabel, name: skillName, target: threshold, success: isPassed },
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

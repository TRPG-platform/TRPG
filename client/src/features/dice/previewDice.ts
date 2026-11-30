export interface PreviewDie {
  faces: number;
  value: number;
}

export function rollPreviewDice(expression: string, terms?: string[], rolledDice?: PreviewDie[]) {
  const normalized = expression.toLowerCase().replace(/\s/g, '').replaceAll('−', '-');
  if (
    !/^[+-]?(?:\d*d\d+(?:k[hl]\d+)?|\d+)(?:[+-](?:\d*d\d+(?:k[hl]\d+)?|\d+))*$/.test(normalized) ||
    !normalized.includes('d')
  ) {
    throw new Error('請輸入擲骰算式，例如 1d100、3d6+2。');
  }

  let diceCount = 0;
  let total = 0;
  for (const term of normalized.match(/[+-]?[^+-]+/g) ?? []) {
    const sign = term.startsWith('-') ? -1 : 1;
    const literal = term.replace(/^[+-]/, '');
    const dice = /^(\d*)d(\d+)(?:k([hl])(\d+))?$/.exec(literal);
    if (!dice) {
      total += sign * Number(literal);
      terms?.push(`${sign < 0 ? '−' : '+'} ${literal}（修正值）`);
      continue;
    }
    const count = Number(dice[1] || 1);
    const faces = Number(dice[2]);
    const keep = dice[4] === undefined ? count : Number(dice[4]);
    diceCount += count;
    if (count < 1 || diceCount > 50) throw new Error('單次可擲 1 到 50 顆骰子。');
    if (faces < 2 || faces > 1000) throw new Error('骰子面數需介於 2 到 1000。');
    if (keep < 1 || keep > count) throw new Error('保留數量需介於 1 到骰子數。');
    const values = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * faces));
    rolledDice?.push(...values.map((value) => ({ faces, value })));
    if (dice[3]) values.sort((a, b) => (dice[3] === 'h' ? b - a : a - b));
    const kept = values.slice(0, keep);
    terms?.push(`${sign < 0 ? '− ' : terms.length ? '+ ' : ''}${kept.join(' + ')}`);
    total += sign * kept.reduce((sum, value) => sum + value, 0);
  }
  if (!Number.isSafeInteger(total)) throw new Error('算式結果超出可接受範圍。');
  return total;
}

export interface PreviewRollRound {
  value: number;
  breakdown: string;
  dice: PreviewDie[];
}

export function rollPreviewRounds(command: string) {
  const input = command.trim();
  // Require an explicit count in the dice expression to keep "3 D6" as one roll.
  const repeated = /^(\d+)\s+(?=\d+\s*d)/i.exec(input);
  const count = repeated ? Number(repeated[1]) : 1;
  if (count < 1 || count > 50) throw new Error('擲骰次數需介於 1 到 50 次。');

  const expression = (repeated ? input.slice(repeated[0].length) : input).toUpperCase();
  const rounds = Array.from({ length: count }, (): PreviewRollRound => {
    const terms: string[] = [];
    const dice: PreviewDie[] = [];
    const value = rollPreviewDice(expression, terms, dice);
    return { value, dice, breakdown: terms.join(' ') };
  });
  return { expression, rounds };
}

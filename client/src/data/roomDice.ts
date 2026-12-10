/** 顯示用的擲骰摘要；暗骰對沒有權限的人不包含數值。 */
export interface RoomDiceDisplay {
  id: string;
  rollerId: string;
  expression: string | null;
  total: number | null;
  diceValues: number[] | null;
  skillName: string | null;
  target: number | null;
  resultLabel: string | null;
  detail: unknown;
  isHidden: boolean;
  createdAt: string;
}

function path(code: string) {
  return `/api/v1/rooms/${encodeURIComponent(code)}/dice-rolls`;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(data?.error?.message ?? '擲骰操作失敗，請稍後再試。');
  }
  return response.json() as Promise<T>;
}

export async function listRoomDice(code: string) {
  const rows = await request<RoomDiceDisplay[]>(path(code));
  const oldest = rows[rows.length - 1];
  const detail = oldest?.detail as { batchId?: unknown; batchCount?: unknown } | null;
  if (rows.length < 50 || typeof detail?.batchId !== 'string' || typeof detail.batchCount !== 'number') return rows;
  const batchId = detail.batchId;
  const sameBatch = (roll: RoomDiceDisplay) => (roll.detail as { batchId?: unknown } | null)?.batchId === batchId;
  if (rows.filter(sameBatch).length >= detail.batchCount) return rows;
  const previous = await request<RoomDiceDisplay[]>(`${path(code)}?before=${encodeURIComponent(oldest.id)}`);
  return [...rows, ...previous.filter(sameBatch)];
}

export function rollRoomDice(code: string, expression: string, isHidden: boolean) {
  return request<RoomDiceDisplay>(path(code), {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ expression, isHidden }),
  });
}

export function rollRoomDiceBatch(code: string, expression: string, rounds: number, isHidden: boolean) {
  return request<RoomDiceDisplay[]>(`${path(code)}/batch`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ expression, rounds, isHidden }),
  });
}

export interface RoomSkillCheckOptions {
  difficulty?: 'normal' | 'hard' | 'extreme';
  bonusDice?: number;
}

export interface RoomSkillCheckResult extends RoomDiceDisplay {
  difficulty: NonNullable<RoomSkillCheckOptions['difficulty']>;
  bonusDice: number;
  isPassed: boolean;
}

export function rollRoomSkill(
  code: string,
  skillId: string,
  isHidden: boolean,
  { difficulty = 'normal', bonusDice = 0 }: RoomSkillCheckOptions = {},
) {
  return request<RoomSkillCheckResult>(`/api/v1/rooms/${encodeURIComponent(code)}/skill-checks`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ skillId, difficulty, bonusDice, isHidden }),
  });
}

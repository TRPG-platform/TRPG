/** 顯示用的擲骰摘要；暗骰對沒有權限的人不包含數值。 */
export interface RoomDiceDisplay {
  id: string;
  rollerId: string;
  expression: string | null;
  total: number | null;
  diceValues: number[] | null;
  /** free = 一般擲骰、skill = 技能或屬性判定、sanity = 理智檢定；別人的暗骰是 null */
  purpose?: 'free' | 'skill' | 'sanity' | null;
  /** 技能 id 或屬性代號（例如 INT、SAN） */
  skillId?: string | null;
  skillName: string | null;
  target: number | null;
  resultLabel: string | null;
  detail: unknown;
  isHidden: boolean;
  createdAt: string;
}

/** 排序和後端一樣：新的在前；時間相同再比 id。 */
function isNewer(a: RoomDiceDisplay, b: RoomDiceDisplay): boolean {
  const difference = Date.parse(a.createdAt) - Date.parse(b.createdAt);
  return difference > 0 || (difference === 0 && a.id > b.id);
}

/**
 * 把即時推送的擲骰直接放進紀錄（#259），不用每次都重新讀取整份清單。
 * 同一筆再收到一次就用新的取代；順序維持新的在前。
 */
export function mergeRoomDice(rows: readonly RoomDiceDisplay[], incoming: readonly RoomDiceDisplay[]): RoomDiceDisplay[] {
  if (!incoming.length) return [...rows];
  const byId = new Map(rows.map((roll) => [roll.id, roll]));
  for (const roll of incoming) byId.set(roll.id, roll);
  return [...byId.values()].sort((a, b) => (isNewer(a, b) ? -1 : isNewer(b, a) ? 1 : 0));
}

/** 推送內容看起來是一筆擲骰紀錄（至少要有 id、擲骰者、時間）。 */
export function isRoomDice(value: unknown): value is RoomDiceDisplay {
  const roll = value as Partial<RoomDiceDisplay> | null;
  return !!roll && typeof roll.id === 'string' && typeof roll.rollerId === 'string' && typeof roll.createdAt === 'string';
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
  /** 調整值：成功、失敗時各擲什麼，例如 1 和 1D6；預設 0 */
  successAdjust?: string;
  failureAdjust?: string;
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
  { difficulty = 'normal', bonusDice = 0, successAdjust = '0', failureAdjust = '0' }: RoomSkillCheckOptions = {},
) {
  return request<RoomSkillCheckResult>(`/api/v1/rooms/${encodeURIComponent(code)}/skill-checks`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ skillId, difficulty, bonusDice, isHidden, successAdjust, failureAdjust }),
  });
}

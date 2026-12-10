import { normalizeRuleData, type InsanityState } from '@takoyaki/shared';
import { ApiError } from '../errors.js';
import type { Prisma } from '../generated/prisma/client.js';

// 理智檢定的扣 SAN（dice-and-checks / percentile-checks「Sanity check」）。
// 擲骰、判定成功失敗、檢查是不是 GM、通知房間，都由呼叫端（遊戲互動）負責。

/** 單次損失達到這個點數，要提示進行 INT 檢定。 */
const INT_CHECK_LOSS = 5;
const PERMANENT_INSANITY: InsanityState = '永久性瘋狂';

export interface SanityLossResult {
  /** 扣之前的 SAN */
  previousSan: number;
  /** 扣之後的 SAN，最低 0 */
  san: number;
  /** 需進行 INT 檢定判定是否陷入暫時性瘋狂 */
  needsIntCheck: boolean;
  /** SAN 歸 0，永久性瘋狂 */
  isPermanentlyInsane: boolean;
}

/** 計算扣 SAN 的結果。loss 是擲出的損失點數，INT 檢定看的是它，不是實際扣掉的點數。 */
export function resolveSanityLoss(previousSan: number, loss: number): SanityLossResult {
  if (!Number.isSafeInteger(loss) || loss < 0) throw new RangeError('SAN 損失必須是 0 以上的整數');
  const san = Math.max(0, previousSan - loss);
  return {
    previousSan,
    san,
    needsIntCheck: loss >= INT_CHECK_LOSS,
    isPermanentlyInsane: san === 0,
  };
}

/**
 * 從角色扣 SAN 並存檔，回傳結果。找不到角色丟 404。
 *
 * 要在 transaction 裡呼叫，而且先鎖房間（和 room-api.ts 修改數值的順序一樣），
 * 再讀 SAN、擲骰、呼叫這裡，判定用的 SAN 才會和扣的 SAN 一致。
 */
export async function applySanityLoss(
  tx: Prisma.TransactionClient,
  characterId: string,
  loss: number,
): Promise<SanityLossResult> {
  // 鎖住角色列再讀，扣 SAN 途中不會被其他修改蓋掉
  await tx.$queryRaw`SELECT id FROM characters WHERE id = ${characterId}::uuid FOR UPDATE`;
  const character = await tx.character.findFirst({
    where: { id: characterId, deletedAt: null },
    select: { ruleData: true },
  });
  if (!character) throw new ApiError(404, 'not-found', '找不到這個角色');

  const { status } = normalizeRuleData(character.ruleData);
  const result = resolveSanityLoss(status.san, loss);
  // 除了 SAN 和瘋狂狀態，其他內容照原樣存回去
  const ruleData = {
    ...(character.ruleData as Prisma.JsonObject),
    status: {
      ...status,
      san: result.san,
      ...(result.isPermanentlyInsane && { insanity: PERMANENT_INSANITY }),
    },
  };
  await tx.character.update({
    where: { id: characterId },
    data: { ruleData: ruleData as Prisma.InputJsonValue },
  });
  return result;
}

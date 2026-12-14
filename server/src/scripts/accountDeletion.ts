import type { Prisma } from '../generated/prisma/client.js';

/**
 * 刪除帳號時，把這個人的劇本全部軟刪除（後端共用規格三.3）。
 * 在呼叫端的交易內執行。別人複製過去的劇本是別人自己的資料列，不受影響。
 */
export async function softDeleteScriptsOfOwner(
  db: Prisma.TransactionClient,
  ownerId: string,
  deletedAt: Date,
): Promise<number> {
  const result = await db.script.updateMany({
    where: { ownerId, deletedAt: null },
    data: { deletedAt },
  });
  return result.count;
}

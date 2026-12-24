import type { Prisma } from '../generated/prisma/client.js';

/**
 * 刪除帳號時，把這個人的角色卡全部軟刪除（後端共用規格三.3）。
 * 在呼叫端的交易內執行；肖像檔案留著，跟一般刪除角色一樣只填 deletedAt。
 */
export async function softDeleteCharactersOfOwner(
  db: Prisma.TransactionClient,
  ownerId: string,
  deletedAt: Date,
): Promise<number> {
  const result = await db.character.updateMany({
    where: { ownerId, deletedAt: null },
    data: { deletedAt },
  });
  return result.count;
}

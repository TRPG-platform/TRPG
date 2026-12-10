import type { Prisma } from '../generated/prisma/client.js';

/** 在呼叫端的交易內確認角色屬於使用者且未刪除。 */
export async function findOwnedCharacter(db: Prisma.TransactionClient, id: string, ownerId: string) {
  // 和刪除角色共用列鎖，避免剛選入房間時同時被刪除。
  await db.$queryRaw`SELECT id FROM characters WHERE id = ${id}::uuid AND owner_id = ${ownerId}::uuid AND deleted_at IS NULL FOR UPDATE`;
  return db.character.findFirst({ where: { id, ownerId, deletedAt: null }, select: { id: true, ruleSystem: true, createdAt: true } });
}

import type { Prisma } from '../generated/prisma/client.js';

/** 在呼叫端的交易內確認可使用且未刪除的劇本。 */
export async function findOwnedScript(db: Prisma.TransactionClient, id: string, ownerId: string) {
  return db.script.findFirst({ where: { id, ownerId, deletedAt: null }, select: { id: true, ruleSystem: true } });
}

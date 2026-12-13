import type { Prisma } from '../generated/prisma/client.js';

/** 在呼叫端的交易內確認角色屬於使用者且未刪除。 */
export async function findOwnedCharacter(db: Prisma.TransactionClient, id: string, ownerId: string) {
  // 和刪除角色共用列鎖，避免剛選入房間時同時被刪除。
  await db.$queryRaw`SELECT id FROM characters WHERE id = ${id}::uuid AND owner_id = ${ownerId}::uuid AND deleted_at IS NULL FOR UPDATE`;
  return db.character.findFirst({ where: { id, ownerId, deletedAt: null }, select: { id: true, ruleSystem: true, createdAt: true } });
}

/** 使用中的房間狀態（character-sheet「Character in use」）。 */
export const IN_USE_ROOM_STATUSES = ['waiting', 'playing'];

/**
 * 角色使用中時的房號；沒有就是 null。一個角色同時只會被選在一間房間。
 * excludeRoomId：選角時排除自己這間房間（在同一間房間重新選同一個角色不算使用中）。
 */
export async function findInUseRoomCode(
  db: Prisma.TransactionClient,
  characterId: string,
  excludeRoomId?: string,
) {
  const member = await db.roomMember.findFirst({
    where: {
      characterId,
      ...(excludeRoomId ? { roomId: { not: excludeRoomId } } : {}),
      room: { deletedAt: null, status: { in: IN_USE_ROOM_STATUSES } },
    },
    select: { room: { select: { roomCode: true } } },
  });
  return member?.room.roomCode ?? null;
}

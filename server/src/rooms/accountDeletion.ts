import type { Prisma } from '../generated/prisma/client.js';

/** 刪除帳號會影響的房間狀態：等待中、跑團中。已結束的房間留著當紀錄。 */
const ACTIVE_ROOM_STATUSES = ['waiting', 'playing'];

/**
 * 刪除帳號時處理房間（user-account「Account settings」）：
 * - 這個人擔任 GM、還沒結束的房間 → 結束（status = ended）
 * - 這個人以玩家加入、還沒結束的房間 → 從成員中移除
 * 房間、聊天與擲骰紀錄都留著。在呼叫端的交易內執行，回傳受影響的房號，
 * 交易成功後由呼叫端通知房間裡的人（realtime publishRoomChange）。
 */
export async function leaveRoomsOfDeletedUser(
  db: Prisma.TransactionClient,
  userId: string,
): Promise<string[]> {
  // 先鎖住受影響的房間，跟房間 API 的 locked() 一樣用 FOR UPDATE，避免同時有人加入、選角或開始
  const rooms = await db.$queryRaw<{ id: string; room_code: string; gm_id: string }[]>`
    SELECT r.id, r.room_code, r.gm_id FROM rooms r
    WHERE r.deleted_at IS NULL
      AND r.status = ANY(${ACTIVE_ROOM_STATUSES})
      AND (r.gm_id = ${userId}::uuid
        OR EXISTS (SELECT 1 FROM room_members m WHERE m.room_id = r.id AND m.user_id = ${userId}::uuid))
    ORDER BY r.id
    FOR UPDATE OF r`;

  const gmRoomIds = rooms.filter((room) => room.gm_id === userId).map((room) => room.id);
  const playerRoomIds = rooms.filter((room) => room.gm_id !== userId).map((room) => room.id);

  if (gmRoomIds.length) {
    await db.room.updateMany({
      where: { id: { in: gmRoomIds } },
      data: { status: 'ended', version: { increment: 1 } },
    });
  }
  if (playerRoomIds.length) {
    await db.roomMember.deleteMany({ where: { roomId: { in: playerRoomIds }, userId } });
    await db.room.updateMany({
      where: { id: { in: playerRoomIds } },
      data: { version: { increment: 1 } },
    });
  }
  return rooms.map((room) => room.room_code);
}

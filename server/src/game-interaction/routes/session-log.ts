// ============================================================
// 匯出團錄 API（規格 session-log-export，#226）
//
//   GET /api/v1/rooms/:roomCode/session-log?include=ooc,whisper,note
//
// 一次回傳過濾好的資料，前端組成 HTML 後下載。跑團中和結束後都能讀。
// 固定有主要頻道、線索、擲骰；場外、自己的私訊、自己的備忘錄要寫在 include 才查、才回傳。
// 每個人只拿得到自己看得到的內容：GM 也不能匯出別人之間的私訊；別人的暗骰只有 GM 有結果。
// ============================================================
import { Router } from 'express';
import type { SessionLog, SessionLogEntry, SessionLogInclude, SessionLogMessage, SessionLogRollResult } from '@takoyaki/shared';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { ApiError } from '../../errors.js'; // ① 帳號組的錯誤格式
import { roomContext } from '../http.js';
import { canSeeMessage } from '../permissions.js';
import { getDisplayNames, getSessionLogRoom } from '../other-groups.js';
import { viewRoll } from './dice.js';

const INCLUDES: readonly string[] = ['ooc', 'whisper', 'note'] satisfies SessionLogInclude[];
/** 跟 client/src/data/roomState.ts 的 DELETED_USER_NAME 一樣 */
const DELETED_USER_NAME = '已刪除的使用者';
const OLDEST_FIRST = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];

function parseIncludes(value: unknown): Set<string> {
  const includes = String(value ?? '').split(',').filter(Boolean);
  if (!includes.every((item) => INCLUDES.includes(item))) {
    throw new ApiError(400, 'validation', 'include 只能是 ooc、whisper、note');
  }
  return new Set(includes);
}

export function sessionLogRouter(prisma: PrismaClient) {
  const router = Router({ mergeParams: true });

  router.get('/', async (req, res) => {
    const ctx = roomContext(res);
    const includes = parseIncludes(req.query.include);
    const { roomId, userId } = ctx;

    const [room, messages, rolls, note] = await Promise.all([
      getSessionLogRoom(prisma, roomId),
      prisma.message.findMany({
        where: {
          roomId,
          deletedAt: null,
          OR: [
            { channel: { in: includes.has('ooc') ? ['main', 'clue', 'ooc'] : ['main', 'clue'] } },
            // 私訊在查詢時就只拿自己參與的
            ...(includes.has('whisper')
              ? [{ channel: 'whisper', OR: [{ senderId: userId }, { recipientId: userId }] }]
              : []),
          ],
        },
        orderBy: OLDEST_FIRST,
      }),
      prisma.diceRoll.findMany({ where: { roomId }, orderBy: OLDEST_FIRST }),
      includes.has('note')
        ? prisma.note.findUnique({ where: { roomId_ownerId: { roomId, ownerId: userId } } })
        : null,
    ]);
    if (!room) throw new ApiError(404, 'not-found', '找不到這個房間');

    const visibleMessages = messages.filter((message) => canSeeMessage(ctx.rules, userId, message));
    const displayNames = await getDisplayNames(prisma, [
      ...room.members.map((member) => member.userId),
      ...visibleMessages.flatMap(({ senderId, recipientId }) => (recipientId ? [senderId, recipientId] : [senderId])),
      ...rolls.map((roll) => roll.rollerId),
    ]);
    const characterNames = new Map(room.members.map((member) => [member.userId, member.character?.name]));
    /** 場外和私訊用的名稱 */
    const displayName = (id: string) => displayNames.get(id) ?? DELETED_USER_NAME;
    /** 主要頻道和擲骰用的名稱：玩家用角色名稱，GM 和沒有角色的玩家用顯示名稱 */
    const gameName = (id: string) =>
      (displayNames.has(id) && id !== ctx.rules.gmId && characterNames.get(id)) || displayName(id);

    const timeline: { id: string; entry: SessionLogEntry }[] = [
      ...visibleMessages.map((message) => {
        const isPersonal = message.channel === 'ooc' || message.channel === 'whisper';
        return {
          id: message.id,
          entry: {
            kind: 'message' as const,
            channel: message.channel as SessionLogMessage['channel'],
            speakerName: message.speakerName ?? (isPersonal ? displayName : gameName)(message.senderId),
            isNpc: message.speakerName !== null,
            recipientName: message.recipientId ? displayName(message.recipientId) : null,
            body: message.body,
            hasImage: message.imageId !== null,
            isEdited: message.editedAt !== null,
            createdAt: message.createdAt.toISOString(),
          },
        };
      }),
      ...rolls.map((row) => {
        const roll = viewRoll(ctx, row); // 看不到的暗骰，結果在這裡已經拿掉
        const result: SessionLogRollResult | null =
          roll.expression === null || roll.diceValues === null || roll.total === null
            ? null
            : {
                expression: roll.expression,
                diceValues: roll.diceValues,
                total: roll.total,
                skillName: roll.skillName,
                target: roll.target,
                difficulty: roll.difficulty,
                bonusDice: roll.bonusDice ?? 0,
                resultLabel: roll.resultLabel,
              };
        return {
          id: row.id,
          entry: {
            kind: 'roll' as const,
            rollerName: gameName(row.rollerId),
            isHidden: row.isHidden,
            result,
            createdAt: roll.createdAt,
          },
        };
      }),
    ];
    const order = (item: (typeof timeline)[number]) => `${item.entry.createdAt} ${item.id}`;
    timeline.sort((a, b) => (order(a) < order(b) ? -1 : 1));

    const isGm = (id: string) => id === ctx.rules.gmId;
    res.json({
      roomCode: room.roomCode,
      scriptTitle: room.scriptTitle,
      ruleSystem: room.ruleSystem,
      exportedAt: new Date().toISOString(),
      members: [...room.members]
        .sort((a, b) => Number(isGm(b.userId)) - Number(isGm(a.userId)))
        .map(({ userId: id, character }) => ({
          role: isGm(id) ? 'gm' : 'pl',
          displayName: displayName(id),
          characterName: character?.name ?? null,
          occupation: character?.occupation ?? null,
          hp: character?.hp ?? null,
          san: character?.san ?? null,
        })),
      entries: timeline.map((item) => item.entry),
      note: includes.has('note') ? (note?.content ?? '') : null,
    } satisfies SessionLog);
  });

  return router;
}

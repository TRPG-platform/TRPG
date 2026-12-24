// ============================================================
// 擲骰 API（規格 dice-and-checks / dice-roller、percentile-checks）
//
//   POST /api/v1/rooms/:roomCode/dice-rolls                 { expression, isHidden }                       一般擲骰
//   GET  /api/v1/rooms/:roomCode/dice-rolls?before=<id>&limit=50                                            擲骰紀錄，新的在上面
//   POST /api/v1/rooms/:roomCode/skill-checks               { skillId, difficulty?, bonusDice?, isHidden?, successAdjust?, failureAdjust? }
//                                                           技能檢定（技能、屬性或理智 SAN）
//
// id 是 UUID，沒有先後順序，所以「新的在上面」用 createdAt 排，時間一樣再用 id 決定順序。
//
// 骰子在「後端」擲，前端只送算式，不能送結果。
// 技能檢定的技能值一律讀伺服器上的角色卡（2026-12-07 決定），前端送來的技能值不理它。
// 擲骰結果不進聊天，只在擲骰紀錄面板顯示。
//
// 理智檢定（skillId = SAN）只判定成敗並擲出調整值（損失），不扣 SAN：SAN 損失暫緩，由 GM 口頭告知（2026-12-10）。
// 還沒做（之後的 PR）：GM 要求玩家檢定。
// ============================================================
import { Router, type Request } from 'express';
import { randomUUID } from 'node:crypto';
import type { Server } from 'socket.io';
import type { PrismaClient, Prisma, DiceRoll as DiceRollRow } from '../../generated/prisma/client.js';
import { ApiError } from '../../errors.js'; // ① 帳號組的錯誤格式
import { isUuid, roomContext, type RoomContext } from '../http.js';
import { canSeeHiddenRoll } from '../permissions.js';
import { DiceError, rollExpression, type RandomSource } from '../dice.js';
import {
  DIFFICULTIES,
  judgeSanity,
  judgeSkill,
  passesDifficulty,
  rollAdjustment,
  rollPercentile,
  type Difficulty,
} from '../percentile.js';
import { getCharacterSkill } from '../other-groups.js';
import type { DiceRoll } from '../types.js';
import { publishDice } from '../../realtime/socket.js';

const PAGE_SIZE = 50;

/**
 * 公開擲骰時，房間裡每個人同步播放骰子動畫（約 2.2 秒）；別人公開擲骰後這段時間內不能擲（dice-roller「Shared roll animation」）。
 * 暗骰不播給別人看，所以不會擋住別人。
 */
export const DICE_BUSY_MS = 3000;

/**
 * 擲骰前先搶這個房間的擲骰權：同一個房間同時只有一個請求在檢查與寫入（交易結束自動釋放），
 * 兩個人同時按也只有一個成功。別人剛公開擲過骰、動畫還沒播完就回 409。
 */
async function claimDice(tx: Prisma.TransactionClient, ctx: RoomContext) {
  await tx.$queryRaw`SELECT 1 AS ok FROM (SELECT pg_advisory_xact_lock(hashtext(${ctx.roomId}))) AS room_lock`;
  const busy = await tx.diceRoll.findFirst({
    where: {
      roomId: ctx.roomId, isHidden: false, rollerId: { not: ctx.userId },
      createdAt: { gt: new Date(Date.now() - DICE_BUSY_MS) },
    },
    select: { id: true },
  });
  if (busy) throw new ApiError(409, 'dice-busy', '其他人正在擲骰，請等動畫播完再擲');
}

// 只查第五組自己的 table。擲骰者的名字由前端用 rollerId 對照房間成員顯示，
// 所以這裡不用去查 ① 帳號組的 users。

/** 某個人看到的擲骰紀錄：別人的暗骰只留下「誰、什麼時候擲了暗骰」，其他全部拿掉（匯出團錄也用這個） */
export function viewRoll(ctx: RoomContext, r: DiceRollRow): DiceRoll {
  if (r.isHidden && !canSeeHiddenRoll(ctx.rules, ctx.userId, r.rollerId)) {
    return {
      id: r.id,
      roomId: r.roomId,
      rollerId: r.rollerId,
      isHidden: true,
      purpose: null,
      expression: null,
      diceValues: null,
      keptValues: null,
      total: null,
      characterId: null,
      skillId: null,
      skillName: null,
      target: null,
      difficulty: null,
      bonusDice: null,
      resultLevel: null,
      resultLabel: null,
      isPassed: null,
      detail: null,
      createdAt: r.createdAt.toISOString(),
    };
  }
  return {
    id: r.id,
    roomId: r.roomId,
    rollerId: r.rollerId,
    isHidden: r.isHidden,
    purpose: r.purpose as DiceRoll['purpose'],
    expression: r.expression,
    diceValues: r.diceValues,
    keptValues: r.keptValues,
    total: r.total,
    characterId: r.characterId,
    skillId: r.skillId,
    skillName: r.skillName,
    target: r.target,
    difficulty: r.difficulty as DiceRoll['difficulty'],
    bonusDice: r.bonusDice,
    resultLevel: r.resultLevel as DiceRoll['resultLevel'],
    resultLabel: r.resultLabel,
    isPassed: r.isPassed,
    detail: r.detail,
    createdAt: r.createdAt.toISOString(),
  };
}

async function notifyRoll(req: Request, prisma: PrismaClient, ctx: RoomContext, row: DiceRollRow) {
  const io = req.app.locals.realtime as Server | undefined;
  if (!io) return;
  try {
    await publishDice(io, prisma, ctx.roomId, (userId) =>
      viewRoll({ ...ctx, userId, isGm: userId === ctx.rules.gmId }, row));
  } catch { console.error('擲骰通知未能送出，紀錄已儲存'); }
}

export function diceRouter(prisma: PrismaClient, random: RandomSource) {
  const router = Router({ mergeParams: true });

  // 一次提交多次擲骰，全部寫入成功後才通知，避免只完成一部分。
  router.post('/batch', async (req, res) => {
    const ctx = roomContext(res);
    const { expression, rounds, isHidden = false } = req.body ?? {};
    if (typeof expression !== 'string' || typeof isHidden !== 'boolean' || !Number.isInteger(rounds) || rounds < 1 || rounds > 50) {
      throw new ApiError(400, 'validation', '請輸入算式及 1 到 50 次擲骰');
    }
    const normalized = expression.replace(/\s+/g, '');
    let outcomes;
    try { outcomes = Array.from({ length: rounds }, () => rollExpression(normalized, random)); }
    catch (err) {
      if (err instanceof DiceError) throw new ApiError(400, 'validation', err.message);
      throw err;
    }
    const batchId = randomUUID();
    const rows = await prisma.$transaction(async (tx) => {
      await claimDice(tx, ctx);
      const created: DiceRollRow[] = [];
      for (const [index, outcome] of outcomes.entries()) {
        created.push(await tx.diceRoll.create({ data: {
          roomId: ctx.roomId, rollerId: ctx.userId, purpose: 'free', expression: normalized,
          diceValues: outcome.diceValues, keptValues: outcome.keptValues, total: outcome.total,
          detail: { terms: outcome.terms, batchId, batchIndex: index, batchCount: rounds }, isHidden,
        } }));
      }
      return created;
    });
    for (const row of rows) await notifyRoll(req, prisma, ctx, row);
    res.status(201).json(rows.map((row) => viewRoll(ctx, row)));
  });

  // ---------- 擲骰 ----------
  router.post('/', async (req, res) => {
    const ctx = roomContext(res);
    if (typeof req.body?.expression !== 'string')
      throw new ApiError(400, 'validation', '算式格式錯誤');
    const expression = req.body.expression.replace(/\s+/g, '');
    const isHidden = req.body.isHidden === true;

    let outcome;
    try {
      outcome = rollExpression(expression, random);
    } catch (err) {
      if (err instanceof DiceError) throw new ApiError(400, 'validation', err.message);
      throw err;
    }

    const row = await prisma.$transaction(async (tx) => {
      await claimDice(tx, ctx);
      return tx.diceRoll.create({
        data: {
          roomId: ctx.roomId,
          rollerId: ctx.userId,
          purpose: 'free',
          expression,
          diceValues: outcome.diceValues,
          keptValues: outcome.keptValues,
          total: outcome.total,
          detail: { terms: outcome.terms },
          isHidden,
        },
      });
    });
    await notifyRoll(req, prisma, ctx, row);
    res.status(201).json(viewRoll(ctx, row));
  });

  // ---------- 擲骰紀錄（新的在上面） ----------
  router.get('/', async (req, res) => {
    const ctx = roomContext(res);
    // 分頁游標：before = 目前畫面上最舊那一筆的 id，回傳比它更舊的紀錄
    let cursor: { createdAt: Date; id: string } | null = null;
    if (req.query.before !== undefined) {
      const before = String(req.query.before);
      cursor = isUuid(before)
        ? await prisma.diceRoll.findFirst({
            where: { id: before, roomId: ctx.roomId },
            select: { createdAt: true, id: true },
          })
        : null;
      if (!cursor) throw new ApiError(400, 'validation', 'before 要是這個房間的擲骰紀錄 id');
    }
    const limit = Math.min(Math.max(Number(req.query.limit) || PAGE_SIZE, 1), PAGE_SIZE);

    const rows = await prisma.diceRoll.findMany({
      where: {
        roomId: ctx.roomId,
        ...(cursor && {
          OR: [
            { createdAt: { lt: cursor.createdAt } },
            { createdAt: cursor.createdAt, id: { lt: cursor.id } },
          ],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    res.json(rows.map((r) => viewRoll(ctx, r)));
  });

  return router;
}

/** 技能 id（例如 spot-hidden、other-language-1）、屬性代號（例如 INT）或理智 SAN */
const SKILL_ID_PATTERN = /^[A-Za-z0-9-]{1,50}$/;

/**
 * 技能檢定：擲自己角色的技能或屬性。
 * 前端只送技能 id、難度、獎懲骰、暗骰；技能名稱和技能值由後端讀角色卡。
 */
export function skillChecksRouter(prisma: PrismaClient, random: RandomSource) {
  const router = Router({ mergeParams: true });

  router.post('/', async (req, res) => {
    const ctx = roomContext(res);
    const {
      skillId,
      difficulty = 'normal',
      bonusDice = 0,
      isHidden = false,
      successAdjust = '0',
      failureAdjust = '0',
    } = req.body ?? {};
    const isSanity = skillId === 'SAN';

    if (typeof skillId !== 'string' || !SKILL_ID_PATTERN.test(skillId)) {
      throw new ApiError(400, 'validation', '請選擇要檢定的技能', {
        skillId: '要是技能 id（例如 spot-hidden）或屬性（例如 INT）',
      });
    }
    if (!DIFFICULTIES.includes(difficulty)) {
      throw new ApiError(400, 'validation', '判定難度只能是 normal、hard 或 extreme');
    }
    if (typeof isHidden !== 'boolean')
      throw new ApiError(400, 'validation', 'isHidden 要是 true 或 false');
    if (typeof successAdjust !== 'string' || typeof failureAdjust !== 'string')
      throw new ApiError(400, 'validation', '調整值要是數字或骰子算式，例如 1 或 1D6');
    if (isSanity && (difficulty !== 'normal' || bonusDice !== 0))
      throw new ApiError(400, 'validation', '理智檢定不能設定判定難度或獎懲骰');

    // 技能值讀伺服器上的角色卡（② 角色、④ 房間成員）；body 裡就算有 target 也不理它
    const skill = await getCharacterSkill(prisma, ctx.roomId, ctx.userId, skillId);
    if (!skill.characterId) throw new ApiError(409, 'no-character', '你在這個房間還沒有選角色');
    if (skill.value === null || skill.name === null)
      throw new ApiError(400, 'validation', '你的角色沒有這個技能');

    let roll;
    try {
      roll = rollPercentile(random, bonusDice);
    } catch (err) {
      if (err instanceof DiceError) throw new ApiError(400, 'validation', err.message);
      throw err;
    }
    // 成功等級用「原本的技能值」判斷（大失敗也是），難度只決定有沒有過；理智檢定只分成功、失敗
    const result = isSanity ? judgeSanity(skill.value, roll.used) : judgeSkill(skill.value, roll.used);
    const isPassed = isSanity
      ? result.level === 'positive'
      : passesDifficulty(result.label, difficulty as Difficulty);
    // 調整值：成功擲 successAdjust、失敗擲 failureAdjust；只記錄數值，不改角色卡
    let adjustment;
    try {
      adjustment = rollAdjustment(successAdjust, failureAdjust, isPassed, random);
    } catch (err) {
      if (err instanceof DiceError) throw new ApiError(400, 'validation', `調整值：${err.message}`);
      throw err;
    }

    const row = await prisma.$transaction(async (tx) => {
      await claimDice(tx, ctx);
      return tx.diceRoll.create({
        data: {
          roomId: ctx.roomId,
          rollerId: ctx.userId,
          characterId: skill.characterId,
          // 理智檢定也存成 skill（skillId = SAN）：資料庫的 dice_rolls_skill_check 規定
          // 只有 skill 可以帶技能 id、技能值、有沒有過，存成 sanity 會被擋
          purpose: 'skill',
          expression: '1d100',
          diceValues: roll.candidates,
          keptValues: [roll.used],
          total: roll.used,
          skillId,
          skillName: skill.name,
          target: skill.value,
          difficulty: difficulty as Difficulty,
          bonusDice,
          resultLevel: result.level,
          resultLabel: result.label,
          isPassed,
          // 只存十位數和個位數：候選點數就是 diceValues、採用的點數就是 total，不重複存
          // 有調整值時另外存 adjustment（成功、失敗的算式，這次擲哪個、總和、每一段的點數）
          detail: {
            percentile: { tens: roll.tens, units: roll.units },
            ...(adjustment ? { adjustment } : {}),
          },
          isHidden,
        },
      });
    });
    await notifyRoll(req, prisma, ctx, row);
    res.status(201).json(viewRoll(ctx, row));
  });

  return router;
}

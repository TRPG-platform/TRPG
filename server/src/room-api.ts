import { randomInt, randomUUID } from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { Prisma, type PrismaClient } from './generated/prisma/client.js';
import { getCurrentUserId } from './currentUser.js';
import { findOwnedScript } from './scripts/ownership.js';
import { findInUseRoomCode, findOwnedCharacter } from './characters/ownership.js';
import { applyRoomStats } from './characters/roomStats.js';
import { toCharacterSummary } from './characters/characterSummary.js';
import { initializeOpeningBackground } from './scripts/script-backgrounds.js';
import { scriptSummary } from './scripts/script-serializer.js';
import type { Server } from 'socket.io';
import { publishRoomChange } from './realtime/socket.js';
import { ApiError as SharedApiError } from './errors.js';
import { readFile } from 'node:fs/promises';
import { coverFile, roomCoverUrl } from './rooms/cover.js';
import { DEFAULT_GUIDE } from '@takoyaki/shared';

type Tx = Prisma.TransactionClient;
async function query<T = Record<string, unknown>>(db: Tx | PrismaClient, sql: string, values: unknown[] = []): Promise<{ rows: T[]; rowCount: number }> {
  const fragments = sql.split(/\$\d+/);
  if (fragments.length !== values.length + 1) throw new Error('SQL parameter count does not match');
  const parts = Object.assign(fragments, { raw: [...fragments] }) as TemplateStringsArray;
  const statement = Prisma.sql(parts, ...values);
  if (/^\s*(SELECT|INSERT.*RETURNING)/i.test(sql)) {
    const rows = await db.$queryRaw<T[]>(statement);
    return { rows, rowCount: rows.length };
  }
  const rowCount = await db.$executeRaw(statement);
  return { rows: [], rowCount };
}


class ApiError extends SharedApiError {
  constructor(status: number, message: string) {
    const codes: Record<number, string> = { 400: 'validation', 401: 'unauthorized', 403: 'forbidden', 404: 'not-found', 409: 'conflict', 503: 'internal' };
    super(status, codes[status] ?? 'internal', message);
  }
}
type Room = { id: string; room_code: string; gm_id: string; script_id: string; rule_system: string; status: string; max_players: number; settings: Record<string, boolean>; hidden_at: Date | null; hidden_reason: string | null };
const defaults = { disallowExistingCharacters: false, disallowPlayerUploads: true, allowGmToPlayerWhispers: true, allowPlayerToPlayerWhispers: true, enableEffects: true, isSceneFullscreen: false };
const codePattern = /^[A-Z0-9]{6}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validText = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const getActor = (req: Request) => {
  const id = getCurrentUserId(req);
  if (!id) throw new ApiError(401, '請先登入');
  return id;
};
const checkSettings = (value: unknown): Record<string, boolean> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, '房間設定格式不正確');
  const entries = Object.entries(value);
  if (entries.some(([key, val]) => !Object.hasOwn(defaults, key) || typeof val !== 'boolean')) throw new ApiError(400, '房間設定包含不支援的項目');
  return Object.fromEntries(entries) as Record<string, boolean>;
};
/** 跑團中的房間結束時，沒有其他跑團中的房間用這本劇本，劇本就標成已完成（script-status-semantics）。 */
async function markScriptCompleted(client: Tx, room: { id: string; scriptId: string }) {
  if (!uuidPattern.test(room.scriptId)) return;
  const stillPlaying = await client.room.count({ where: { scriptId: room.scriptId, status: 'playing', deletedAt: null, id: { not: room.id } } });
  if (stillPlaying) return;
  await client.script.updateMany({ where: { id: room.scriptId, deletedAt: null, status: 'in_progress' }, data: { status: 'completed' } });
}

/**
 * 結束房間：GM 解散和管理員下架（#256）共用。房間改成 ended、version 加一，跑團中的房間把劇本標成已完成。
 * 呼叫的人要先鎖住房間、確認還沒結束；通知房間裡的人（publishRoomChange）在 transaction 外面做。
 */
export async function endRoom(client: Tx, room: { id: string; status: string; scriptId: string }) {
  await client.room.update({ where: { id: room.id }, data: { status: 'ended', version: { increment: 1 } } });
  if (room.status === 'playing') await markScriptCompleted(client, room);
}

/**
 * GM 打開「禁止玩家使用既有角色」時，已經選了既有角色的玩家變回尚未選角色，也取消準備。
 * 既有角色＝加入這間房間之前就建立的角色，和選角色時的檢查一樣。
 */
async function cancelExistingCharacters(client: Tx, roomId: string) {
  const members = await client.roomMember.findMany({
    where: { roomId, characterId: { not: null } }, select: { userId: true, characterId: true, joinedAt: true },
  });
  const characters = await client.character.findMany({
    where: { id: { in: members.flatMap((item) => item.characterId ?? []) } }, select: { id: true, createdAt: true },
  });
  const createdAt = new Map(characters.map((character) => [character.id, character.createdAt]));
  const userIds = members.filter((item) => {
    const created = createdAt.get(item.characterId ?? '');
    return created !== undefined && created < item.joinedAt;
  }).map((item) => item.userId);
  if (userIds.length) {
    await client.roomMember.updateMany({ where: { roomId, userId: { in: userIds } }, data: { characterId: null, isReady: false } });
  }
}

/** 已下架的房間（#256）：GM 看得到原因，其他人看不到。加入房間時比其他檢查先擋。 */
function hiddenRoomError(room: Room, actor: string) {
  const message = room.gm_id === actor ? `這個房間已被管理員下架：${room.hidden_reason ?? ''}` : '這個房間已被管理員下架';
  return new SharedApiError(409, 'room-hidden', message);
}

function makeCode(): string { const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; return Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(''); }
const wrap = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => { void fn(req, res).catch(next); };

export function roomRouter(db: PrismaClient): Router {
  const router = Router();
  async function notify(req: Request, kickedUserId?: string) {
    const io = req.app.locals.realtime as Server | undefined;
    if (!io) return;
    try { await publishRoomChange(io, db, String(req.params.roomCode).toUpperCase(), kickedUserId); }
    catch { console.error('房間通知未能送出，資料已儲存'); }
  }
  async function locked<T>(code: string, fn: (client: Tx, room: Room) => Promise<T>): Promise<T> {
    if (!codePattern.test(code)) throw new ApiError(400, '房號必須是六位英文字母或數字');
    return db.$transaction(async (client) => {
      const result = await query<Room>(client, 'SELECT * FROM rooms WHERE room_code = $1 AND deleted_at IS NULL FOR UPDATE', [code]);
      if (!result.rows[0]) throw new ApiError(404, '找不到這個房號');
      return fn(client, result.rows[0]);
    });
  }

  const gm = (room: Room, actor: string) => { if (room.gm_id !== actor) throw new ApiError(403, '只有 GM 可以操作'); };
  const waiting = (room: Room) => { if (room.status !== 'waiting') throw new ApiError(409, '房間目前不是等待中'); };
  const member = async (client: Tx, room: Room, actor: string) => { const item = await client.roomMember.findUnique({ where: { roomId_userId: { roomId: room.id, userId: actor } } }); if (!item) throw new ApiError(403, '你不是這個房間的成員'); return item; };
  const bump = async (client: Tx, room: Room) => { await client.room.update({ where: { id: room.id }, data: { version: { increment: 1 } } }); };
  const normalized = (req: Request) => String(req.params.roomCode).toUpperCase();
  // 劇本的遊玩狀態由房間決定（script-status-semantics）：開始跑團＝進行中；
  // GM 結束劇本、而且沒有其他跑團中的房間用這本劇本＝已完成。草稿或已發布的劇本只在這兩個時間點改變。
  const markScriptPlaying = async (client: Tx, room: Room) => {
    if (!uuidPattern.test(room.script_id)) return;
    await client.script.updateMany({ where: { id: room.script_id, deletedAt: null }, data: { status: 'in_progress' } });
  };

  router.get('/recruiting', wrap(async (req, res) => {
    const sql = req.query.sort === 'created'
      ? `SELECT r.id AS "roomId", r.room_code AS "roomCode", s.title, r.rule_system AS "ruleLabel", s.player_min AS "playerMin", s.player_max AS "playerMax", r.max_players AS "maxPlayers", r.scheduled_at AS "scheduledAt", r.created_at AS "createdAt", s.tags[1] AS tag, s.category AS "playStyle", s.cover_url AS "scriptCoverUrl", (SELECT count(*)::int FROM room_members m WHERE m.room_id=r.id AND m.user_id<>r.gm_id) AS "joinedCount" FROM rooms r JOIN scripts s ON s.id::text=r.script_id AND s.deleted_at IS NULL WHERE r.deleted_at IS NULL AND r.is_public=true AND r.status='waiting' AND r.scheduled_at > now() ORDER BY r.created_at DESC`
      : `SELECT r.id AS "roomId", r.room_code AS "roomCode", s.title, r.rule_system AS "ruleLabel", s.player_min AS "playerMin", s.player_max AS "playerMax", r.max_players AS "maxPlayers", r.scheduled_at AS "scheduledAt", r.created_at AS "createdAt", s.tags[1] AS tag, s.category AS "playStyle", s.cover_url AS "scriptCoverUrl", (SELECT count(*)::int FROM room_members m WHERE m.room_id=r.id AND m.user_id<>r.gm_id) AS "joinedCount" FROM rooms r JOIN scripts s ON s.id::text=r.script_id AND s.deleted_at IS NULL WHERE r.deleted_at IS NULL AND r.is_public=true AND r.status='waiting' AND r.scheduled_at > now() ORDER BY r.scheduled_at, r.created_at DESC`;
    const result = await query<{ roomCode: string; playStyle: string; scriptCoverUrl: string | null }>(db, sql);
    // 玩法＝劇本類型（調查劇本／冒險劇本／其他）；封面＝劇本封面，改走房間的封面網址，其他人才讀得到
    res.json(result.rows.map(({ scriptCoverUrl, ...row }) => ({
      ...row, playStyle: row.playStyle || '—', coverUrl: roomCoverUrl(row.roomCode, scriptCoverUrl),
    })));
  }));
  // 首頁近期開團：等待中或跑團中、我是 GM 或玩家的房間，關掉頁面後可以從首頁回去（home-page「Upcoming recruiting games」）
  router.get('/mine', wrap(async (req, res) => {
    const actor = getActor(req);
    const order = req.query.sort === 'created' ? 'r.created_at DESC' : 'r.scheduled_at NULLS LAST, r.created_at DESC';
    const sql = `SELECT r.id AS "roomId", r.room_code AS "roomCode", s.title, r.rule_system AS "ruleLabel", s.player_min AS "playerMin", s.player_max AS "playerMax", r.max_players AS "maxPlayers", r.scheduled_at AS "scheduledAt", r.created_at AS "createdAt", s.category AS "playStyle", s.cover_url AS "scriptCoverUrl", r.status, CASE WHEN r.gm_id = $1::uuid THEN 'gm' ELSE 'pl' END AS role, (SELECT count(*)::int FROM room_members m WHERE m.room_id=r.id AND m.user_id<>r.gm_id) AS "joinedCount" FROM rooms r JOIN scripts s ON s.id::text=r.script_id AND s.deleted_at IS NULL WHERE r.deleted_at IS NULL AND r.status IN ('waiting', 'playing') AND (r.gm_id = $2::uuid OR EXISTS (SELECT 1 FROM room_members m WHERE m.room_id=r.id AND m.user_id = $3::uuid)) ORDER BY ${order}`;
    const result = await query<{ roomCode: string; playStyle: string; scriptCoverUrl: string | null }>(db, sql, [actor, actor, actor]);
    res.json(result.rows.map(({ scriptCoverUrl, ...row }) => ({
      ...row, playStyle: row.playStyle || '—', coverUrl: roomCoverUrl(row.roomCode, scriptCoverUrl),
    })));
  }));
  // 房間封面（劇本封面）：登入後，公開且等待中的房間（近期開團）或房間成員可以看
  router.get('/:roomCode/cover', wrap(async (req, res) => {
    const actor = getActor(req);
    const code = normalized(req);
    const notFound = () => new ApiError(404, '找不到封面');
    if (!codePattern.test(code)) throw notFound();
    const room = await db.room.findFirst({
      where: { roomCode: code, deletedAt: null },
      select: { id: true, gmId: true, scriptId: true, isPublic: true, status: true },
    });
    if (!room || !uuidPattern.test(room.scriptId)) throw notFound();
    const isRecruiting = room.isPublic && room.status === 'waiting';
    if (!isRecruiting && !(await db.roomMember.findUnique({ where: { roomId_userId: { roomId: room.id, userId: actor } } }))) throw notFound();
    const script = await db.script.findFirst({ where: { id: room.scriptId, ownerId: room.gmId, deletedAt: null }, select: { ownerId: true, coverUrl: true } });
    const file = script && coverFile(script.ownerId, script.coverUrl);
    if (!file) throw notFound();
    const bytes = await readFile(file.path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') throw notFound();
      throw error;
    });
    res.set({ 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
    res.type(file.filename).send(bytes);
  }));
  router.post('/', wrap(async (req, res) => {
    const actor = getActor(req); const { scriptId, ruleSystem, maxPlayers, scheduledAt, isPublic, settings } = req.body ?? {};
    if (typeof scriptId !== 'string' || !uuidPattern.test(scriptId) || !validText(ruleSystem, 50) || !Number.isInteger(maxPlayers) || maxPlayers < 1 || maxPlayers > 10 || (isPublic !== undefined && typeof isPublic !== 'boolean') || (scheduledAt != null && (typeof scheduledAt !== 'string' || Number.isNaN(Date.parse(scheduledAt))))) throw new ApiError(400, '劇本、規則、人數或時間格式不正確');
    const flags = { ...defaults, ...(settings === undefined ? {} : checkSettings(settings)) };
    for (let attempt = 0; attempt < 10; attempt++) {
      const id = randomUUID(); const code = makeCode();
      const created = await db.$transaction(async (client) => {
        const script = await findOwnedScript(client, scriptId, actor);
        if (!script) throw new ApiError(404, '找不到劇本');
        if (script.ruleSystem !== ruleSystem) throw new ApiError(400, '房間規則與劇本不一致');
        const inserted = await query(client, 'INSERT INTO rooms (id, room_code, gm_id, script_id, rule_system, max_players, scheduled_at, is_public, settings, guide) VALUES ($1::uuid,$2,$3,$4,$5,$6,$7::timestamptz,$8,$9::jsonb,$10) ON CONFLICT (room_code) DO NOTHING RETURNING room_code', [id, code, actor, scriptId, ruleSystem, maxPlayers, scheduledAt ?? null, isPublic ?? false, JSON.stringify(flags), DEFAULT_GUIDE]);
        if (!inserted.rowCount) return false;
        await client.roomMember.create({ data: { roomId: id, userId: actor } });
        return true;
      });
      if (created) { res.status(201).json({ roomCode: code, id }); return; }
    }
    throw new ApiError(503, '無法產生房號，請稍後再試');
  }));
  router.get('/:roomCode/state', wrap(async (req, res) => {
    const actor = getActor(req); const result = await locked(normalized(req), async (client, room) => {
      const currentMember = await member(client, room, actor);
      const r = await query(client, `SELECT id, room_code AS "roomCode", gm_id AS "gmId", script_id AS "scriptId", rule_system AS "ruleSystem", max_players AS "maxPlayers", scheduled_at AS "scheduledAt", is_public AS "isPublic", status, settings, announcement, announcement_updated_at AS "announcementUpdatedAt", guide, version, created_at AS "createdAt" FROM rooms WHERE id=$1::uuid`, [room.id]);
      // 已下架（#256）：多帶 hiddenAt；GM 再帶 hiddenReason，其他人看不到原因
      // 時間用 Prisma 讀，原始 SQL 讀 Prisma 寫入的時間會差 8 小時
      if (room.hidden_at) {
        const hidden = await client.room.findUniqueOrThrow({ where: { id: room.id }, select: { hiddenAt: true, hiddenReason: true } });
        Object.assign(r.rows[0], { hiddenAt: hidden.hiddenAt?.toISOString(), ...(room.gm_id === actor ? { hiddenReason: hidden.hiddenReason } : {}) });
      }
      const members = await query<{ userId: string; characterId: string | null; isReady: boolean; joinedAt: Date }>(client, `SELECT user_id AS "userId", character_id AS "characterId", is_ready AS "isReady", joined_at AS "joinedAt" FROM room_members WHERE room_id=$1::uuid ORDER BY joined_at`, [room.id]);
      const memberIds = members.rows.map((item) => item.userId);
      const characterIds = members.rows.flatMap((item) => item.characterId ? [item.characterId] : []);
      // 中途退出的玩家：訊息和擲骰紀錄還在，畫面要用原本的名稱顯示。刪除帳號的人不列，維持「已刪除的使用者」
      const [senders, rollers] = room.status === 'waiting' ? [[], []] : await Promise.all([
        client.message.findMany({ where: { roomId: room.id, senderId: { notIn: memberIds } }, distinct: ['senderId'], select: { senderId: true } }),
        client.diceRoll.findMany({ where: { roomId: room.id, rollerId: { notIn: memberIds } }, distinct: ['rollerId'], select: { rollerId: true } }),
      ]);
      const departedIds = [...new Set([...senders.map((item) => item.senderId), ...rollers.map((item) => item.rollerId)])];
      const departedMembers = departedIds.length ? (await client.user.findMany({
        where: { id: { in: departedIds }, deletedAt: null }, select: { id: true, displayName: true },
      })).map((user) => ({ userId: user.id, displayName: user.displayName })) : [];
      const [users, characters, script, eligibleCharacters] = await Promise.all([
        client.user.findMany({ where: { id: { in: memberIds }, deletedAt: null }, select: { id: true, displayName: true, avatarUrl: true } }),
        client.character.findMany({ where: { id: { in: characterIds }, deletedAt: null }, select: { id: true, ownerId: true, name: true, occupation: true, ruleData: true, portraitUrl: true } }),
        uuidPattern.test(room.script_id)
          ? client.script.findFirst({ where: { id: room.script_id, deletedAt: null } })
          : Promise.resolve(null),
        client.character.findMany({ where: { ownerId: actor, deletedAt: null,
          ...(room.settings.disallowExistingCharacters ? { createdAt: { gte: currentMember.joinedAt } } : {}),
          ruleSystem: room.rule_system }, select: { id: true } }),
      ]);
      const io = req.app.locals.realtime as import('socket.io').Server | undefined;
      const online = new Set([...(io?.sockets.adapter.rooms.get(`room:${room.id}`) ?? [])]
        .map((id) => io?.sockets.sockets.get(id)?.data.userId));
      const decorated = members.rows.map((item) => {
        const user = users.find((entry) => entry.id === item.userId);
        const character = characters.find((entry) => entry.id === item.characterId && entry.ownerId === item.userId);
        const summary = character ? toCharacterSummary(character) : null;
        return { ...item, isOnline: online.has(item.userId), occupation: summary?.occupation ?? null, hp: summary?.hp ?? null, san: summary?.san ?? null,
          displayName: user?.displayName ?? '已刪除的使用者',
          avatarUrl: user?.avatarUrl ?? null, characterName: character?.name ?? null,
          characterPortraitUrl: character?.portraitUrl ?? null };
      });
      return { room: r.rows[0], members: decorated, departedMembers, currentUserId: actor,
        script: script ? { ...scriptSummary(script), coverUrl: roomCoverUrl(room.room_code, script.coverUrl) } : null,
        eligibleCharacterIds: eligibleCharacters.map((character) => character.id), version: r.rows[0].version };
    }); res.json(result);
  }));
  router.post('/:roomCode/join', wrap(async (req, res) => {
    const actor = getActor(req); const result = await locked(normalized(req), async (c, room) => {
      if (room.hidden_at) throw hiddenRoomError(room, actor);
      const existing = await query<{ count: number; total: number; ready: number }>(c, 'SELECT 1 FROM room_members WHERE room_id=$1::uuid AND user_id=$2', [room.id, actor]);
      if (existing.rowCount) { if (room.status === 'ended') throw new ApiError(409, '這場跑團已經結束'); return { status: room.status, alreadyMember: true }; }
      if (room.status === 'playing') throw new ApiError(409, '跑團已經開始，無法加入');
      if (room.status === 'ended') throw new ApiError(409, '這場跑團已經結束');
      const count = await query<{ count: number; total: number; ready: number }>(c, 'SELECT count(*)::int AS count FROM room_members WHERE room_id=$1::uuid AND user_id<>$2', [room.id, room.gm_id]);
      if (count.rows[0].count >= room.max_players) throw new ApiError(409, '這個房間已經滿了');
      await c.roomMember.create({ data: { roomId: room.id, userId: actor } }); await bump(c, room); return { status: room.status, alreadyMember: false };
    }); if (!result.alreadyMember) await notify(req); res.json(result);
  }));
  router.post('/:roomCode/leave', wrap(async (req, res) => {
    // 等待中、跑團中的玩家都能離開；跑團中離開後不能再加入（room-lobby「Leave the game room」）
    const actor = getActor(req); await locked(normalized(req), async (c, room) => { if (room.status === 'ended') throw new ApiError(409, '房間已結束'); await member(c, room, actor); if (room.gm_id === actor) throw new ApiError(403, 'GM 請使用解散房間'); await c.roomMember.delete({ where: { roomId_userId: { roomId: room.id, userId: actor } } }); await bump(c, room); }); await notify(req); res.json({ ok: true });
  }));
  // GM 踢除等待中房間的玩家（room-lobby「Remove a player」）；之後可以用房號再加入
  router.delete('/:roomCode/members/:userId', wrap(async (req, res) => {
    const actor = getActor(req); const target = String(req.params.userId).toLowerCase();
    if (!uuidPattern.test(target)) throw new ApiError(404, '這位玩家已經不在房間');
    await locked(normalized(req), async (c, room) => {
      gm(room, actor); waiting(room);
      if (target === room.gm_id) throw new ApiError(400, '不能踢除 GM');
      const removed = await c.roomMember.deleteMany({ where: { roomId: room.id, userId: target } });
      if (!removed.count) throw new ApiError(404, '這位玩家已經不在房間');
      await bump(c, room);
    });
    await notify(req, target); res.json({ ok: true });
  }));
  router.post('/:roomCode/disband', wrap(async (req, res) => {
    const actor = getActor(req); await locked(normalized(req), async (c, room) => { gm(room, actor); if (room.status === 'ended') throw new ApiError(409, '房間已結束'); await endRoom(c, { id: room.id, status: room.status, scriptId: room.script_id }); }); await notify(req); res.json({ ok: true });
  }));
  router.patch('/:roomCode/settings', wrap(async (req, res) => {
    const actor = getActor(req); const changes = checkSettings(req.body?.settings); await locked(normalized(req), async (c, room) => { gm(room, actor); if (room.status === 'ended') throw new ApiError(409, '房間已結束'); if (room.status !== 'waiting' && 'disallowExistingCharacters' in changes) throw new ApiError(409, '開始後不能變更角色限制'); if (changes.disallowExistingCharacters) await cancelExistingCharacters(c, room.id); await c.room.update({ where: { id: room.id }, data: { settings: { ...room.settings, ...changes }, version: { increment: 1 } } }); }); await notify(req); res.json({ ok: true });
  }));
  router.patch('/:roomCode/character', wrap(async (req, res) => {
    const actor = getActor(req); const { characterId } = req.body ?? {}; if (typeof characterId !== 'string' || !uuidPattern.test(characterId)) throw new ApiError(400, '角色 ID 不正確');
    await locked(normalized(req), async (c, room) => { waiting(room); if (room.gm_id === actor) throw new ApiError(403, 'GM 不需選擇玩家角色'); const membership = await member(c, room, actor); if (membership.isReady && membership.characterId !== characterId) throw new SharedApiError(409, 'ready-locked', '已準備，請先取消準備再更換角色'); const character = await findOwnedCharacter(c, characterId, actor); if (!character) throw new ApiError(404, '找不到角色'); if (character.ruleSystem !== room.rule_system) throw new ApiError(400, '角色規則與房間不一致'); if (room.settings.disallowExistingCharacters && character.createdAt < membership.joinedAt) throw new ApiError(409, '此房間禁止使用加入前建立的角色'); const inUseRoomCode = await findInUseRoomCode(c, characterId, room.id); if (inUseRoomCode) throw new SharedApiError(409, 'character-in-use', `這個角色正在其他房間使用（房號 ${inUseRoomCode}）`); await c.roomMember.update({ where: { roomId_userId: { roomId: room.id, userId: actor } }, data: { characterId, isReady: false } }); await bump(c, room); }); await notify(req); res.json({ ok: true });
  }));
  router.get('/:roomCode/members/:userId/character/summary', wrap(async (req, res) => {
    const actor = getActor(req); const target = String(req.params.userId);
    if (!uuidPattern.test(target)) throw new ApiError(404, '找不到角色');
    const character = await locked(normalized(req), async (client, room) => {
      await member(client, room, actor);
      const targetMember = await member(client, room, target);
      if (!targetMember.characterId) throw new ApiError(404, '尚未選擇角色');
      const found = await client.character.findFirst({ where: { id: targetMember.characterId, ownerId: target, deletedAt: null } });
      if (!found) throw new ApiError(404, '找不到角色');
      return toCharacterSummary(found);
    });
    res.json(character);
  }));
  router.get('/:roomCode/members/:userId/character', wrap(async (req, res) => {
    const actor = getActor(req); const target = String(req.params.userId);
    if (!uuidPattern.test(target)) throw new ApiError(404, '找不到角色');
    const character = await locked(normalized(req), async (client, room) => {
      await member(client, room, actor);
      if (actor !== room.gm_id && actor !== target) throw new ApiError(403, '無法查看這張角色卡');
      const targetMember = await member(client, room, target);
      if (!targetMember.characterId) throw new ApiError(404, '尚未選擇角色');
      const found = await client.character.findFirst({
        where: { id: targetMember.characterId, ownerId: target, deletedAt: null },
        select: { id: true, ownerId: true, name: true, occupation: true, portraitUrl: true,
          ruleSystem: true, ruleData: true, tags: true, updatedAt: true },
      });
      if (!found) throw new ApiError(404, '找不到角色');
      return found;
    });
    res.json(character);
  }));
  router.patch('/:roomCode/members/:userId/stats', wrap(async (req, res) => {
    const actor = getActor(req); const target = String(req.params.userId);
    const { changes, updatedAt } = req.body ?? {};
    if (!uuidPattern.test(target) || typeof updatedAt !== 'string' || Number.isNaN(Date.parse(updatedAt))) throw new ApiError(400, '角色或更新時間格式不正確');
    await locked(normalized(req), async (client, room) => {
      await member(client, room, actor);
      if (room.status !== 'playing') throw new ApiError(409, '只有遊戲中可以修改數值');
      if (actor !== room.gm_id && actor !== target) throw new ApiError(403, '無法修改其他玩家的角色');
      if (actor !== room.gm_id && changes && typeof changes === 'object' && !Array.isArray(changes) &&
        Object.keys(changes).some((key) => ['STR', 'DEX', 'CON', 'INT', 'APP', 'POW', 'SIZ', 'EDU'].includes(key))) {
        throw new ApiError(403, '玩家只能修改目前狀態');
      }
      const targetMember = await member(client, room, target);
      if (!targetMember.characterId) throw new ApiError(404, '尚未選擇角色');
      const character = await client.character.findFirst({ where: { id: targetMember.characterId, ownerId: target, deletedAt: null } });
      if (!character) throw new ApiError(404, '找不到角色');
      let ruleData;
      try { ruleData = applyRoomStats(character, changes, actor === room.gm_id); }
      catch (error) { throw new ApiError(400, error instanceof Error ? error.message : '數值不正確'); }
      const result = await client.character.updateMany({
        where: { id: character.id, ownerId: target, deletedAt: null, updatedAt: new Date(updatedAt) },
        data: { ruleData: ruleData as unknown as Prisma.InputJsonValue },
      });
      if (result.count === 0) throw new ApiError(409, '角色已在別處更新，請重新讀取');
      await bump(client, room);
    });
    await notify(req); res.json({ ok: true });
  }));
  router.patch('/:roomCode/ready', wrap(async (req, res) => {
    const actor = getActor(req); const { isReady } = req.body ?? {}; if (typeof isReady !== 'boolean') throw new ApiError(400, '準備狀態必須是 true 或 false');
    await locked(normalized(req), async (c, room) => { waiting(room); if (room.gm_id === actor) throw new ApiError(403, 'GM 不需按準備'); const m = await member(c, room, actor); if (isReady && !m.characterId) throw new ApiError(409, '請先選擇角色'); await c.roomMember.update({ where: { roomId_userId: { roomId: room.id, userId: actor } }, data: { isReady } }); await bump(c, room); }); await notify(req); res.json({ ok: true });
  }));
  router.patch('/:roomCode/announcement', wrap(async (req, res) => {
    const actor = getActor(req); const { body } = req.body ?? {}; if (body !== null && (typeof body !== 'string' || body.length > 1000)) throw new ApiError(400, '公告不可超過 1000 字');
    await locked(normalized(req), async (c, room) => { gm(room, actor); if (room.status === 'ended') throw new ApiError(409, '房間已結束'); await c.room.update({ where: { id: room.id }, data: { announcement: body, announcementUpdatedAt: new Date(), version: { increment: 1 } } }); }); await notify(req); res.json({ ok: true });
  }));
  router.patch('/:roomCode/guide', wrap(async (req, res) => {
    const actor = getActor(req); const { body } = req.body ?? {}; if (body !== null && (typeof body !== 'string' || body.length > 10000)) throw new ApiError(400, '團務須知格式不正確');
    await locked(normalized(req), async (c, room) => { gm(room, actor); if (room.status === 'ended') throw new ApiError(409, '房間已結束'); await c.room.update({ where: { id: room.id }, data: { guide: body, version: { increment: 1 } } }); }); await notify(req); res.json({ ok: true });
  }));
  router.patch('/:roomCode/script', wrap(async (req, res) => {
    const actor = getActor(req); const { scriptId } = req.body ?? {}; if (typeof scriptId !== 'string' || !uuidPattern.test(scriptId)) throw new ApiError(400, '劇本 ID 不正確');
    await locked(normalized(req), async (c, room) => { gm(room, actor); waiting(room); const ready = await query<{ count: number; total: number; ready: number }>(c, 'SELECT 1 FROM room_members WHERE room_id=$1::uuid AND is_ready=true LIMIT 1', [room.id]); if (ready.rowCount) throw new ApiError(409, '已有玩家準備，無法更換劇本'); const script = await findOwnedScript(c, scriptId, actor); if (!script) throw new ApiError(404, '找不到劇本'); if (script.ruleSystem !== room.rule_system) throw new ApiError(400, '房間規則與劇本不一致'); await c.room.update({ where: { id: room.id }, data: { scriptId, version: { increment: 1 } } }); }); await notify(req); res.json({ ok: true });
  }));
  router.post('/:roomCode/start', wrap(async (req, res) => {
    const actor = getActor(req); await locked(normalized(req), async (c, room) => { gm(room, actor); waiting(room); const script = uuidPattern.test(room.script_id) ? await c.script.findFirst({ where: { id: room.script_id, deletedAt: null }, select: { id: true } }) : null; if (!script) throw new ApiError(409, '這個房間的劇本已被刪除，請重新選擇劇本'); const r = await query<{ count: number; total: number; ready: number }>(c, 'SELECT count(*)::int AS total, count(*) FILTER (WHERE is_ready=true)::int AS ready FROM room_members WHERE room_id=$1::uuid AND user_id<>$2', [room.id, actor]); if (!r.rows[0].total || r.rows[0].ready !== r.rows[0].total) throw new ApiError(409, '請等待所有玩家準備'); await initializeOpeningBackground(c, room.id); await c.room.update({ where: { id: room.id }, data: { status: 'playing', version: { increment: 1 } } }); await markScriptPlaying(c, room); }); await notify(req); res.json({ ok: true });
  }));
  return router;
}

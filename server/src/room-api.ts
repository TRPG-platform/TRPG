import { randomInt, randomUUID } from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { Prisma, type PrismaClient } from './generated/prisma/client.js';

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


class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
type Room = { id: string; room_code: string; gm_id: string; script_id: string; status: string; max_players: number; settings: Record<string, boolean> };
const defaults = { disallowExistingCharacters: false, disallowPlayerUploads: true, allowGmToPlayerWhispers: true, allowPlayerToPlayerWhispers: true, enableEffects: true };
const codePattern = /^[A-Z0-9]{6}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 128;
const validText = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const getActor = (req: Request) => {
  if (process.env.ROOM_DEV_AUTH !== 'true' || process.env.NODE_ENV === 'production') throw new ApiError(503, '登入驗證尚未接上，請在本機明確啟用測試身分模式');
  const id = req.header('x-dev-user-id');
  if (!id || !uuidPattern.test(id)) throw new ApiError(401, '請提供 UUID 格式的本機測試身分');
  return id;
};
const checkSettings = (value: unknown): Record<string, boolean> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, '房間設定格式不正確');
  const entries = Object.entries(value);
  if (entries.some(([key, val]) => !Object.hasOwn(defaults, key) || typeof val !== 'boolean')) throw new ApiError(400, '房間設定包含不支援的項目');
  return Object.fromEntries(entries) as Record<string, boolean>;
};
function makeCode(): string { const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; return Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(''); }
const wrap = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => { void fn(req, res).catch(next); };

export function roomRouter(db: PrismaClient): Router {
  const router = Router();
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

  router.get('/recruiting', wrap(async (_req, res) => {
    const result = await query(db, `SELECT room_code AS "roomCode", script_id AS "scriptId", rule_system AS "ruleSystem", max_players AS "maxPlayers", scheduled_at AS "scheduledAt" FROM rooms WHERE deleted_at IS NULL AND is_public=true AND status='waiting' AND (scheduled_at IS NULL OR scheduled_at > now()) ORDER BY scheduled_at NULLS LAST, created_at DESC`);
    res.json(result.rows);
  }));
  router.post('/', wrap(async (req, res) => {
    const actor = getActor(req); const { scriptId, ruleSystem, maxPlayers, scheduledAt, isPublic, settings } = req.body ?? {};
    if (!validId(scriptId) || !validText(ruleSystem, 50) || !Number.isInteger(maxPlayers) || maxPlayers < 1 || maxPlayers > 8 || (isPublic !== undefined && typeof isPublic !== 'boolean') || (scheduledAt != null && (typeof scheduledAt !== 'string' || Number.isNaN(Date.parse(scheduledAt))))) throw new ApiError(400, '劇本、規則、人數或時間格式不正確');
    const flags = { ...defaults, ...(settings === undefined ? {} : checkSettings(settings)) };
    for (let attempt = 0; attempt < 10; attempt++) {
      const id = randomUUID(); const code = makeCode();
      const created = await db.$transaction(async (client) => {
        const inserted = await query(client, 'INSERT INTO rooms (id, room_code, gm_id, script_id, rule_system, max_players, scheduled_at, is_public, settings) VALUES ($1::uuid,$2,$3,$4,$5,$6,$7::timestamptz,$8,$9::jsonb) ON CONFLICT (room_code) DO NOTHING RETURNING room_code', [id, code, actor, scriptId, ruleSystem, maxPlayers, scheduledAt ?? null, isPublic ?? false, JSON.stringify(flags)]);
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
      await member(client, room, actor);
      const r = await query(client, `SELECT id, room_code AS "roomCode", gm_id AS "gmId", script_id AS "scriptId", rule_system AS "ruleSystem", max_players AS "maxPlayers", scheduled_at AS "scheduledAt", is_public AS "isPublic", status, settings, announcement, announcement_updated_at AS "announcementUpdatedAt", guide, version, created_at AS "createdAt" FROM rooms WHERE id=$1::uuid`, [room.id]);
      const members = await query(client, `SELECT user_id AS "userId", character_id AS "characterId", is_ready AS "isReady", joined_at AS "joinedAt" FROM room_members WHERE room_id=$1::uuid ORDER BY joined_at`, [room.id]);
      return { room: r.rows[0], members: members.rows, version: r.rows[0].version };
    }); res.json(result);
  }));
  router.post('/:roomCode/join', wrap(async (req, res) => {
    const actor = getActor(req); const result = await locked(normalized(req), async (c, room) => {
      const existing = await query<{ count: number; total: number; ready: number }>(c, 'SELECT 1 FROM room_members WHERE room_id=$1::uuid AND user_id=$2', [room.id, actor]);
      if (existing.rowCount) { if (room.status === 'ended') throw new ApiError(409, '這場跑團已經結束'); return { status: room.status, alreadyMember: true }; }
      if (room.status === 'playing') throw new ApiError(409, '跑團已經開始，無法加入');
      if (room.status === 'ended') throw new ApiError(409, '這場跑團已經結束');
      const count = await query<{ count: number; total: number; ready: number }>(c, 'SELECT count(*)::int AS count FROM room_members WHERE room_id=$1::uuid AND user_id<>$2', [room.id, room.gm_id]);
      if (count.rows[0].count >= room.max_players) throw new ApiError(409, '這個房間已經滿了');
      await c.roomMember.create({ data: { roomId: room.id, userId: actor } }); await bump(c, room); return { status: room.status, alreadyMember: false };
    }); res.json(result);
  }));
  router.post('/:roomCode/leave', wrap(async (req, res) => {
    const actor = getActor(req); await locked(normalized(req), async (c, room) => { waiting(room); await member(c, room, actor); if (room.gm_id === actor) throw new ApiError(403, 'GM 請使用解散房間'); await c.roomMember.delete({ where: { roomId_userId: { roomId: room.id, userId: actor } } }); await bump(c, room); }); res.json({ ok: true });
  }));
  router.post('/:roomCode/disband', wrap(async (req, res) => {
    const actor = getActor(req); await locked(normalized(req), async (c, room) => { gm(room, actor); if (room.status === 'ended') throw new ApiError(409, '房間已結束'); await c.room.update({ where: { id: room.id }, data: { status: 'ended', version: { increment: 1 } } }); }); res.json({ ok: true });
  }));
  router.patch('/:roomCode/settings', wrap(async (req, res) => {
    const actor = getActor(req); const changes = checkSettings(req.body?.settings); await locked(normalized(req), async (c, room) => { gm(room, actor); if (room.status === 'ended') throw new ApiError(409, '房間已結束'); if (room.status !== 'waiting' && 'disallowExistingCharacters' in changes) throw new ApiError(409, '開始後不能變更角色限制'); await c.room.update({ where: { id: room.id }, data: { settings: { ...room.settings, ...changes }, version: { increment: 1 } } }); }); res.json({ ok: true });
  }));
  router.patch('/:roomCode/character', wrap(async (req, res) => {
    const actor = getActor(req); const { characterId } = req.body ?? {}; if (typeof characterId !== 'string' || !uuidPattern.test(characterId)) throw new ApiError(400, '角色 ID 不正確');
    await locked(normalized(req), async (c, room) => { waiting(room); if (room.gm_id === actor) throw new ApiError(403, 'GM 不需選擇玩家角色'); await member(c, room, actor); await c.roomMember.update({ where: { roomId_userId: { roomId: room.id, userId: actor } }, data: { characterId, isReady: false } }); await bump(c, room); }); res.json({ ok: true });
  }));
  router.patch('/:roomCode/ready', wrap(async (req, res) => {
    const actor = getActor(req); const { isReady } = req.body ?? {}; if (typeof isReady !== 'boolean') throw new ApiError(400, '準備狀態必須是 true 或 false');
    await locked(normalized(req), async (c, room) => { waiting(room); if (room.gm_id === actor) throw new ApiError(403, 'GM 不需按準備'); const m = await member(c, room, actor); if (isReady && !m.characterId) throw new ApiError(409, '請先選擇角色'); await c.roomMember.update({ where: { roomId_userId: { roomId: room.id, userId: actor } }, data: { isReady } }); await bump(c, room); }); res.json({ ok: true });
  }));
  router.patch('/:roomCode/announcement', wrap(async (req, res) => {
    const actor = getActor(req); const { body } = req.body ?? {}; if (body !== null && (typeof body !== 'string' || body.length > 1000)) throw new ApiError(400, '公告不可超過 1000 字');
    await locked(normalized(req), async (c, room) => { gm(room, actor); if (room.status === 'ended') throw new ApiError(409, '房間已結束'); await c.room.update({ where: { id: room.id }, data: { announcement: body, announcementUpdatedAt: new Date(), version: { increment: 1 } } }); }); res.json({ ok: true });
  }));
  router.patch('/:roomCode/guide', wrap(async (req, res) => {
    const actor = getActor(req); const { body } = req.body ?? {}; if (body !== null && (typeof body !== 'string' || body.length > 10000)) throw new ApiError(400, '團務須知格式不正確');
    await locked(normalized(req), async (c, room) => { gm(room, actor); if (room.status === 'ended') throw new ApiError(409, '房間已結束'); await c.room.update({ where: { id: room.id }, data: { guide: body, version: { increment: 1 } } }); }); res.json({ ok: true });
  }));
  router.patch('/:roomCode/script', wrap(async (req, res) => {
    const actor = getActor(req); const { scriptId } = req.body ?? {}; if (!validId(scriptId)) throw new ApiError(400, '劇本 ID 不正確');
    await locked(normalized(req), async (c, room) => { gm(room, actor); waiting(room); const ready = await query<{ count: number; total: number; ready: number }>(c, 'SELECT 1 FROM room_members WHERE room_id=$1::uuid AND is_ready=true LIMIT 1', [room.id]); if (ready.rowCount) throw new ApiError(409, '已有玩家準備，無法更換劇本'); await c.room.update({ where: { id: room.id }, data: { scriptId, version: { increment: 1 } } }); }); res.json({ ok: true });
  }));
  router.post('/:roomCode/start', wrap(async (req, res) => {
    const actor = getActor(req); await locked(normalized(req), async (c, room) => { gm(room, actor); waiting(room); const r = await query<{ count: number; total: number; ready: number }>(c, 'SELECT count(*)::int AS total, count(*) FILTER (WHERE is_ready=true)::int AS ready FROM room_members WHERE room_id=$1::uuid AND user_id<>$2', [room.id, actor]); if (!r.rows[0].total || r.rows[0].ready !== r.rows[0].total) throw new ApiError(409, '請等待所有玩家準備'); await c.room.update({ where: { id: room.id }, data: { status: 'playing', version: { increment: 1 } } }); }); res.json({ ok: true });
  }));
  router.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    void next;
    if (error instanceof ApiError) {
      const codes: Record<number, string> = { 400: 'validation', 401: 'unauthorized', 403: 'forbidden', 404: 'not-found', 409: 'conflict', 503: 'internal' };
      res.status(error.status).json({ error: { code: codes[error.status] ?? 'internal', message: error.message } });
      return;
    }
    console.error('房間 API 發生錯誤', error);
    res.status(500).json({ error: { code: 'internal', message: '伺服器或資料庫發生錯誤' } });
  });
  return router;
}

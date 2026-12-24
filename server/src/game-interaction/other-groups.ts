// ============================================================
// 第五組需要「問別組」的事，全部集中在這個檔案
//
// 第五組的路由檔（routes/）不會直接查別組的 table，一律呼叫這裡的函式。
// 這樣別組的 table 名稱、欄位、id 型別跟這裡想的不一樣時，只要改這個檔案
// （之後補外鍵時，也要改 schema.prisma「遊戲互動」段的 @relation）。
//
// TODO(① 帳號、② 角色、③ 劇本素材、④ 房間大廳)：
//   Room、RoomMember 照 #126（房間）、Character 照 #121（角色）PR 裡的 model 寫；
//   這些 model 還沒合併進 dev，所以這個檔案要等各組合併後才編譯得過。
//   Asset（素材）目前沒有任何一組建，由誰做待確認。
//   如果別組提供了現成的檢查函式（例如「是不是成員」），就改成呼叫他們的（後端共用規格 三.4）。
//   房間、角色、素材都是軟刪除，查詢一律加 deletedAt: null（AGENTS.md 12.4）。
// ============================================================
import type { PrismaClient } from '../generated/prisma/client.js';
import type { RoomRules } from './permissions.js';
import { isUuid } from './http.js';
import { ALL_SKILLS, deriveSheet, normalizeRuleData, type AttributeKey, type CharacterSummary } from '@takoyaki/shared';
import { toCharacterSummary } from '../characters/characterSummary.js';

/** 房間的權限資訊：第五組需要知道房間的 UUID、誰是 GM、私訊開關、目前使用者是不是成員 */
export interface RoomAccess {
  roomId: string;
  isMember: boolean;
  status: string;
  rules: RoomRules;
}

/**
 * 私訊開關沒寫在設定裡時用的預設值（跟第四組 Allen 的 room-api.ts 一樣）。
 * TODO(④ 房間大廳)：合併後改用第四組匯出的預設值，不要兩邊各寫一份。
 */
const DEFAULT_WHISPER_SETTINGS = {
  allowGmToPlayerWhispers: true,
  allowPlayerToPlayerWhispers: true,
};

/** 從房間設定（rooms.settings，JSON）讀一個開關；沒有或不是 true/false 就用預設值 */
function readFlag(settings: unknown, key: keyof typeof DEFAULT_WHISPER_SETTINGS): boolean {
  const value =
    settings && typeof settings === 'object'
      ? (settings as Record<string, unknown>)[key]
      : undefined;
  return typeof value === 'boolean' ? value : DEFAULT_WHISPER_SETTINGS[key];
}

/** 房號：6 碼英文大寫或數字（跟 #126 rooms 的 CHECK 一樣） */
const ROOM_CODE_PATTERN = /^[A-Z0-9]{6}$/;

/** 用房號讀房間的權限資訊；房間不存在或已刪除回 null。（④ 房間大廳） */
export async function getRoomAccess(
  prisma: PrismaClient,
  roomCode: string,
  userId: string,
): Promise<RoomAccess | null> {
  // 房號不分大小寫，跟 #126 一樣先轉大寫；格式不對當成找不到（後端共用規格 四.3）
  const code = String(roomCode).toUpperCase();
  if (!ROOM_CODE_PATTERN.test(code)) return null;
  const room = await prisma.room.findFirst({ where: { roomCode: code, deletedAt: null } });
  if (!room) return null;
  return {
    roomId: room.id,
    isMember: await isRoomMember(prisma, room.id, userId),
    status: room.status,
    rules: {
      gmId: room.gmId,
      allowGmToPlayerWhispers: readFlag(room.settings, 'allowGmToPlayerWhispers'),
      allowPlayerToPlayerWhispers: readFlag(room.settings, 'allowPlayerToPlayerWhispers'),
    },
  };
}

/** 某個人是不是這個房間的成員（私訊收件人要檢查）。roomId、userId 都是 UUID。（④ 房間大廳） */
export async function isRoomMember(
  prisma: PrismaClient,
  roomId: string,
  userId: string,
): Promise<boolean> {
  if (!isUuid(userId)) return false;
  const member = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId, userId } },
  });
  return member !== null;
}

/** 屬性也能檢定（規格：技能或屬性）。代號同 shared 的 ATTRIBUTE_KEYS */
const ATTRIBUTE_NAMES: Record<string, string> = {
  STR: '力量',
  CON: '體質',
  DEX: '敏捷',
  APP: '外貌',
  POW: '意志',
  INT: '智力',
  SIZ: '體型',
  EDU: '教育',
  LUCK: '幸運',
};

/** 技能檢定要用的角色、技能名稱和技能值。沒有選角色或角色沒有這個技能時，對應的欄位是 null */
export interface CharacterSkill {
  characterId: string | null;
  /** 技能或屬性的名稱（擲的當下抄一份到擲骰紀錄） */
  name: string | null;
  value: number | null;
}

/**
 * 玩家在這個房間用的角色，和它某個技能或屬性的最終值。（④ 房間成員的角色、② 角色卡）
 * skillId：技能用 shared 的技能 id（例如 spot-hidden），屬性用 ATTRIBUTE_KEYS（例如 INT、LUCK），理智用 SAN。
 * 技能值一律讀伺服器上的角色卡，不信前端送來的值。
 *
 * 角色卡儲存原始輸入，最終值由共用規則計算，不能直接信任前端送來的目標值。
 */
export async function getCharacterSkill(
  prisma: PrismaClient,
  roomId: string,
  userId: string,
  skillId: string,
): Promise<CharacterSkill> {
  const none = { characterId: null, name: null, value: null };
  // #126 的 RoomMember 只有 characterId 欄位、沒有連到 Character 的關聯，所以分兩次查
  const member = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId, userId } },
    select: { characterId: true },
  });
  if (!member?.characterId) return none;
  // 角色一定要是自己的、而且沒被刪除（④ 選角色時也要檢查，這裡再擋一次）
  const character = await prisma.character.findFirst({
    where: { id: member.characterId, ownerId: userId, deletedAt: null },
    select: { id: true, ruleData: true, occupation: true },
  });
  if (!character) return none;

  const data = normalizeRuleData(character.ruleData);
  const sheet = deriveSheet(data, character.occupation);
  const notFound = { characterId: character.id, name: null, value: null };

  // 理智檢定：用角色目前的 SAN（不是上限）
  if (skillId === 'SAN') return { characterId: character.id, name: '理智', value: data.status.san };
  if (Object.hasOwn(ATTRIBUTE_NAMES, skillId)) {
    const value = skillId === 'LUCK' ? data.status.luck : sheet.attributes[skillId as AttributeKey].current;
    return { characterId: character.id, name: ATTRIBUTE_NAMES[skillId], value };
  }
  const definition = ALL_SKILLS.find((item) => item.id === skillId);
  const derived = sheet.skills[skillId];
  if (!definition || !derived) return notFound;
  const customName = data.skills.find((item) => item.id === skillId)?.customName?.trim();
  return { characterId: character.id, name: customName ? `${definition.name}：${customName}` : definition.name, value: derived.final };
}

/** 匯出團錄要用的房間資料 */
export interface SessionLogRoom {
  roomCode: string;
  ruleSystem: string;
  /** 劇本已刪除或沒有名稱時是 null */
  scriptTitle: string | null;
  /** 依加入時間排；沒有選角色、角色已刪除時 character 是 null */
  members: { userId: string; character: CharacterSummary | null }[];
}

/** 讀匯出團錄要用的房號、劇本名稱、成員和角色；房間不存在或已刪除回 null。（④ 房間、③ 劇本、② 角色） */
export async function getSessionLogRoom(
  prisma: PrismaClient,
  roomId: string,
): Promise<SessionLogRoom | null> {
  const room = await prisma.room.findFirst({ where: { id: roomId, deletedAt: null } });
  if (!room) return null;
  const members = await prisma.roomMember.findMany({ where: { roomId }, orderBy: { joinedAt: 'asc' } });
  const [script, characters] = await Promise.all([
    isUuid(room.scriptId)
      ? prisma.script.findFirst({ where: { id: room.scriptId, deletedAt: null }, select: { title: true } })
      : null,
    prisma.character.findMany({
      where: { id: { in: members.flatMap((member) => member.characterId ?? []) }, deletedAt: null },
      select: { id: true, ownerId: true, name: true, occupation: true, portraitUrl: true, ruleData: true },
    }),
  ]);
  return {
    roomCode: room.roomCode,
    ruleSystem: room.ruleSystem,
    scriptTitle: script?.title.trim() || null,
    members: members.map(({ userId, characterId }) => {
      const character = characters.find((item) => item.id === characterId && item.ownerId === userId);
      return { userId, character: character ? toCharacterSummary(character) : null };
    }),
  };
}

/** 使用者的顯示名稱；已刪除的帳號不在結果裡。（① 帳號） */
export async function getDisplayNames(
  prisma: PrismaClient,
  userIds: string[],
): Promise<Map<string, string>> {
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(userIds)] }, deletedAt: null },
    select: { id: true, displayName: true },
  });
  return new Map(users.map((user) => [user.id, user.displayName]));
}

export interface RoomAsset {
  id: string;
  category: 'background' | 'portrait' | 'prop';
  name: string;
}

// TODO(素材表)：目前沒有任何一組建 Asset model，下面照規格 scene-assets 假設
//   Asset { id, roomId, category: background／portrait／prop, name, deletedAt }，素材表做好後對照調整。

/** 讀這個房間的某個素材；不存在、已刪除或不屬於這個房間回 null。（③ 劇本素材） */
export async function getRoomAsset(
  _prisma: PrismaClient,
  _roomId: string,
  _assetId: unknown,
): Promise<RoomAsset | null> {
  void _prisma; void _roomId; void _assetId;
  throw new Error('房間素材尚未整合');
}

/** 這些素材 id 裡，哪些還存在、而且屬於這個房間（素材被刪掉時，場景要略過它）。（③ 劇本素材） */
export async function getExistingRoomAssetIds(
  _prisma: PrismaClient,
  _roomId: string,
  _ids: string[],
): Promise<Set<string>> {
  void _prisma; void _roomId; void _ids;
  throw new Error('房間素材尚未整合');
}

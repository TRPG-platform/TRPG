// 測試網站預覽模式的「假後端」（只在測試網站分支 codex/team-integration-1214，不進 dev）。
//
// 預覽模式下，所有 /api/ 請求都在瀏覽器裡由這裡回答，完全不會送到真的伺服器：
// - 假遊戲房（房號 PREVIEW_ROOM_CODE）：每次載入隨機套用一本測試劇本（tests/fixtures），
//   有 GM 和四位玩家，聊天、擲骰、換場景、改數值、備忘錄都能操作，但只存在這個分頁的記憶體，重新整理就清空
// - 其他 /api/ 請求一律擋下（回 404），所以不會開房、不會留下任何紀錄
// - 即時連線也是假的：操作後直接通知畫面，和真的伺服器推送的格式一樣
//
// 回傳格式照真的伺服器（server/src/room-api.ts、server/src/game-interaction/）；
// 之後遊戲房加了新的 API，要在這裡補上，不然預覽時那個功能會顯示錯誤。

import {
  ALL_SKILLS,
  ATTRIBUTE_KEYS,
  deriveSheet,
  normalizeRuleData,
  type AttributeKey,
  type Character,
  type CharacterSummary,
  type SessionLog,
} from '@takoyaki/shared';
import { mockCharacters } from '../../data/mockCharacters';
import type { RoomApiMessage } from '../../data/roomMessages';
import type { RoomAsset } from '../../data/roomScenes';
import type { RoomStateSnapshot } from '../../data/roomState';
import { PREVIEW_ROOM_CODE, previewBackend } from './previewMode';

// ---------- 測試劇本 ----------

interface FixtureScript {
  title: string;
  ruleSystem: string;
  category: string;
  synopsis: string;
  tags: string[];
  playerMin: number | null;
  playerMax: number | null;
  estimatedHoursMin: number | null;
  estimatedHoursMax: number | null;
  coverUrl: string | null;
  content: {
    chapters?: { id: string }[];
    scenes: { id: string; chapterId?: string; name: string; imageUrl?: string | null; parentId?: string | null }[];
    npcs: { id: string; name: string; imageUrl?: string | null }[];
  };
}

// 測試網站開站時匯入的那五本（deploy/team-test/seed.mjs），只在用到時才載入
const FIXTURES = import.meta.glob<FixtureScript>('../../../../tests/fixtures/*.json', { import: 'default' });

// ---------- 房間成員 ----------

const ROOM_ID = '7e570000-0000-4000-8000-0000000000ff';
const SCRIPT_ID = '7e570000-0000-4000-8000-0000000000fe';
const GM_ID = '7e570000-0000-4000-8000-000000000000';
const PLAYER_IDS = [1, 2, 3, 4].map((n) => `7e570000-0000-4000-8000-00000000000${n}`);
const PLAYER_NAMES = ['玩家一', '玩家二', '玩家三', '玩家四'];
// 第七位乘客的玩家立繪（測試網站的組員帳號也用這幾張）
const PORTRAIT_BASE =
  'https://raw.githubusercontent.com/TRPG-platform/TRPG/5eb984f6faced39f8824d8e9de84162530312cdb/docs/testing/test-script-seventh-passenger/pl/';
const PORTRAITS = ['lin-yan', 'gao-liqun', 'xu-xinrou', 'zhou-dachuan'].map((name) => `${PORTRAIT_BASE}${name}.png`);

const ROOM_PREFIX = `/api/v1/rooms/${PREVIEW_ROOM_CODE}`;

class PreviewError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

type Json = Record<string, unknown>;

interface StoredMessage extends RoomApiMessage {
  /** 發言時發言者所在的場景（決定立繪出現在哪個場景） */
  sceneId: string | null;
  imageUrl: string | null;
}

interface StoredRoll {
  id: string;
  roomId: string;
  rollerId: string;
  isHidden: boolean;
  purpose: 'free' | 'skill';
  expression: string;
  diceValues: number[];
  keptValues: number[];
  total: number;
  characterId: string | null;
  skillId: string | null;
  skillName: string | null;
  target: number | null;
  difficulty: 'normal' | 'hard' | 'extreme' | null;
  bonusDice: number;
  resultLevel: string | null;
  resultLabel: string | null;
  isPassed: boolean | null;
  detail: unknown;
  createdAt: string;
}

// ---------- 擲骰（照 server/src/game-interaction/dice.ts、percentile.ts） ----------

const random = (sides: number) => 1 + Math.floor(Math.random() * sides);

type TermResult =
  | { type: 'dice'; sign: 1 | -1; count: number; sides: number; keep: { mode: 'h' | 'l'; count: number } | null; values: number[]; kept: number[] }
  | { type: 'const'; sign: 1 | -1; value: number };

function rollExpression(input: string) {
  const text = input.replace(/\s+/g, '').toLowerCase();
  if (text === '' || text.length > 80) throw new PreviewError(400, '算式格式錯誤');
  const pattern = /([+-]?)(?:(\d*)d(\d+)(?:k([hl])(\d+))?|(\d+))/y;
  const terms: TermResult[] = [];
  let index = 0;
  let totalDice = 0;
  while (index < text.length) {
    pattern.lastIndex = index;
    const m = pattern.exec(text);
    if (!m || (terms.length === 0 && m[1] !== '') || (terms.length > 0 && m[1] === '')) {
      throw new PreviewError(400, '算式格式錯誤');
    }
    const sign = m[1] === '-' ? -1 : 1;
    if (m[6] !== undefined) {
      terms.push({ type: 'const', sign, value: Number(m[6]) });
    } else {
      const count = m[2] === '' ? 1 : Number(m[2]);
      const sides = Number(m[3]);
      totalDice += count;
      if (count < 1 || totalDice > 200 || sides < 2 || sides > 1000) throw new PreviewError(400, '算式格式錯誤');
      const keep = m[4] ? { mode: m[4] as 'h' | 'l', count: Number(m[5]) } : null;
      if (keep && (keep.count < 1 || keep.count > count)) throw new PreviewError(400, '保留數量不能超過骰子數');
      const values = Array.from({ length: count }, () => random(sides));
      const kept = keep ? [...values].sort((a, b) => (keep.mode === 'h' ? b - a : a - b)).slice(0, keep.count) : values;
      terms.push({ type: 'dice', sign, count, sides, keep, values, kept });
    }
    index = pattern.lastIndex;
  }
  let total = 0;
  const diceValues: number[] = [];
  const keptValues: number[] = [];
  for (const term of terms) {
    if (term.type === 'const') {
      total += term.sign * term.value;
      continue;
    }
    diceValues.push(...term.values);
    keptValues.push(...term.kept);
    total += term.sign * term.kept.reduce((sum, value) => sum + value, 0);
  }
  return { diceValues, keptValues, total, terms };
}

const LABELS = ['大失敗', '失敗', '成功', '困難成功', '極限成功', '大成功'] as const;
const REQUIRED = { normal: '成功', hard: '困難成功', extreme: '極限成功' } as const;

function judgeSkill(target: number, roll: number): { level: string; label: (typeof LABELS)[number] } {
  if (roll === 1) return { level: 'best', label: '大成功' };
  if ((roll >= 96 && target < 50) || roll === 100) return { level: 'worst', label: '大失敗' };
  if (roll <= Math.floor(target / 5)) return { level: 'positive', label: '極限成功' };
  if (roll <= Math.floor(target / 2)) return { level: 'positive', label: '困難成功' };
  if (roll <= target) return { level: 'positive', label: '成功' };
  return { level: 'negative', label: '失敗' };
}

// ---------- 假房間 ----------

function createRoom(script: FixtureScript, viewer: string) {
  const startedAt = Date.now() - 40 * 60_000;
  const at = (minutes: number) => new Date(startedAt + minutes * 60_000).toISOString();
  const now = () => new Date().toISOString();
  const newId = () => crypto.randomUUID();

  let version = 1;
  let status: 'playing' | 'ended' = 'playing';
  const settings = {
    disallowExistingCharacters: false,
    disallowPlayerUploads: false,
    allowGmToPlayerWhispers: true,
    allowPlayerToPlayerWhispers: true,
    enableEffects: true,
  };
  const texts = { announcement: null as string | null, announcementUpdatedAt: null as string | null, guide: null as string | null };

  // 四位玩家的角色：沿用「我的角色卡」的假角色，換成測試立繪
  const characters = new Map<string, Character>(
    PLAYER_IDS.map((userId, index) => {
      const source = mockCharacters[index % mockCharacters.length];
      return [userId, { ...structuredClone(source), ownerId: userId, portraitUrl: PORTRAITS[index], updatedAt: at(0) }];
    }),
  );
  const sheetOf = (character: Character) => {
    const data = normalizeRuleData(character.ruleData);
    return { data, derived: deriveSheet(data, character.occupation) };
  };
  const summaryOf = (character: Character): CharacterSummary => {
    const { data, derived } = sheetOf(character);
    return {
      id: character.id,
      name: character.name,
      occupation: character.occupation,
      portraitUrl: character.portraitUrl,
      hp: { current: data.status.hp, max: derived.maximums.hp },
      san: { current: data.status.san, max: derived.maximums.san },
      excerpt: (data.backstory.story || data.identity.appearance || '').slice(0, 200),
    };
  };

  // 劇本的場景（照 server/src/scripts/script-backgrounds.ts：章節順序、只取第一層、有圖片的）
  const chapterOrder = new Map((script.content.chapters ?? []).map((chapter, index) => [chapter.id, index]));
  const backgrounds = script.content.scenes
    .filter((scene) => !scene.parentId && typeof scene.imageUrl === 'string')
    .sort((a, b) => (chapterOrder.get(a.chapterId ?? '') ?? 0) - (chapterOrder.get(b.chapterId ?? '') ?? 0))
    .map((scene) => ({ id: scene.id, name: scene.name, imageUrl: scene.imageUrl as string }));
  const npcs = script.content.npcs.map((npc) => ({ id: npc.id, name: npc.name, imageUrl: npc.imageUrl ?? null }));
  const uploads = new Map<string, { asset: RoomAsset; url: string }>();
  const first = backgrounds[0]?.id ?? null;
  const second = backgrounds[1]?.id ?? null;

  // 每個人目前在哪個場景；玩家可以去哪些場景（GM 開放的）、去過哪些
  const locations = new Map<string, string | null>([GM_ID, ...PLAYER_IDS].map((id) => [id, first]));
  const access = new Map(PLAYER_IDS.map((id) => [id, [first, second].filter((item): item is string => item !== null)]));
  const visited = new Map(PLAYER_IDS.map((id) => [id, new Set(first ? [first] : [])]));
  const overlays = new Map<string, { portraits: string[]; prop: string | null }>();
  const overlayOf = (sceneId: string | null) => (sceneId && overlays.get(sceneId)) || { portraits: [], prop: null };
  const sceneName = (id: string | null) =>
    backgrounds.find((item) => item.id === id)?.name ?? uploads.get(id ?? '')?.asset.name ?? '';

  // ---------- 訊息 ----------
  const messages: StoredMessage[] = [];
  function addMessage(input: {
    senderId: string;
    channel: RoomApiMessage['channel'];
    body: string;
    recipientId?: string | null;
    speakerNpcId?: string | null;
    imageUrl?: string | null;
    createdAt?: string;
  }): StoredMessage {
    const npc = input.speakerNpcId ? npcs.find((item) => item.id === input.speakerNpcId) : undefined;
    const message: StoredMessage = {
      id: newId(),
      roomId: ROOM_ID,
      senderId: input.senderId,
      channel: input.channel,
      recipientId: input.recipientId ?? null,
      speakerNpcId: npc?.id ?? null,
      speakerName: npc?.name ?? null,
      body: input.body,
      hasImage: Boolean(input.imageUrl),
      createdAt: input.createdAt ?? now(),
      editedAt: null,
      deleted: false,
      sceneId: locations.get(input.senderId) ?? null,
      imageUrl: input.imageUrl ?? null,
    };
    messages.push(message);
    return message;
  }
  const toApi = (message: StoredMessage): RoomApiMessage => {
    const api: Partial<StoredMessage> = { ...message };
    delete api.sceneId;
    delete api.imageUrl;
    return api as RoomApiMessage;
  };

  // 一開始就有一點對話，畫面才看得出聊天、立繪的樣子
  const [npcA, npcB] = npcs;
  addMessage({ senderId: GM_ID, channel: 'main', body: `（預覽）歡迎來到《${script.title}》。`, createdAt: at(1) });
  if (npcA) addMessage({ senderId: GM_ID, channel: 'main', speakerNpcId: npcA.id, body: '……你們終於來了。', createdAt: at(2) });
  addMessage({ senderId: PLAYER_IDS[0], channel: 'main', body: '這裡是哪裡？', createdAt: at(3) });
  addMessage({ senderId: PLAYER_IDS[1], channel: 'main', body: '我先看看四周有什麼。', createdAt: at(4) });
  if (npcB) addMessage({ senderId: GM_ID, channel: 'main', speakerNpcId: npcB.id, body: '別亂碰那些東西。', createdAt: at(5) });
  addMessage({ senderId: PLAYER_IDS[2], channel: 'ooc', body: '我晚點要先下線喔～', createdAt: at(6) });
  addMessage({ senderId: GM_ID, channel: 'clue', body: `線索：${sceneName(first)}裡有一張寫著日期的紙條。`, createdAt: at(7) });
  addMessage({ senderId: PLAYER_IDS[0], channel: 'whisper', recipientId: GM_ID, body: 'GM，我想偷偷把紙條藏起來。', createdAt: at(8) });

  // ---------- 擲骰 ----------
  const rolls: StoredRoll[] = [];
  function addRoll(roll: Omit<StoredRoll, 'id' | 'roomId' | 'createdAt'> & { createdAt?: string }): StoredRoll {
    const row: StoredRoll = { ...roll, id: newId(), roomId: ROOM_ID, createdAt: roll.createdAt ?? now() };
    rolls.unshift(row);
    return row;
  }
  const freeRoll = (rollerId: string, expression: string, isHidden: boolean, createdAt?: string) => {
    const outcome = rollExpression(expression);
    return addRoll({
      rollerId, isHidden, purpose: 'free', expression: expression.replace(/\s+/g, ''),
      diceValues: outcome.diceValues, keptValues: outcome.keptValues, total: outcome.total,
      characterId: null, skillId: null, skillName: null, target: null, difficulty: null, bonusDice: 0,
      resultLevel: null, resultLabel: null, isPassed: null, detail: { terms: outcome.terms }, createdAt,
    });
  };
  freeRoll(PLAYER_IDS[1], '1D100', false, at(4));
  freeRoll(PLAYER_IDS[0], '1D20', false, at(9));

  function skillRoll(rollerId: string, body: Json): StoredRoll {
    const character = characters.get(rollerId);
    if (!character) throw new PreviewError(409, '你在這個房間還沒有選角色');
    const skillId = String(body.skillId ?? '');
    const difficulty = (['normal', 'hard', 'extreme'] as const).find((item) => item === body.difficulty) ?? 'normal';
    const bonusDice = Number(body.bonusDice ?? 0);
    if (!Number.isInteger(bonusDice) || Math.abs(bonusDice) > 2) throw new PreviewError(400, '獎勵骰或懲罰骰最多 2 顆');
    // 調整值與理智檢定（照 server skill-checks，#270）
    const successAdjust = body.successAdjust ?? '0';
    const failureAdjust = body.failureAdjust ?? '0';
    if (typeof successAdjust !== 'string' || typeof failureAdjust !== 'string') throw new PreviewError(400, '調整值要是數字或骰子算式，例如 1 或 1D6');
    const isSanity = skillId === 'SAN';
    if (isSanity && (difficulty !== 'normal' || bonusDice !== 0)) throw new PreviewError(400, '理智檢定不能設定判定難度或獎懲骰');
    const { data, derived } = sheetOf(character);
    let name: string | null = null;
    let value: number | null = null;
    if (isSanity) {
      name = '理智';
      value = data.status.san;
    } else if ((ATTRIBUTE_KEYS as readonly string[]).includes(skillId)) {
      name = skillId === 'LUCK' ? '幸運' : skillId;
      value = derived.attributes[skillId as AttributeKey].current;
    } else if (derived.skills[skillId]) {
      name = data.skills.find((skill) => skill.id === skillId)?.customName
        || ALL_SKILLS.find((skill) => skill.id === skillId)?.name
        || skillId;
      value = derived.skills[skillId].final;
    }
    if (name === null || value === null) throw new PreviewError(400, '你的角色沒有這個技能');
    const digit = () => random(10) % 10;
    const tens = Array.from({ length: Math.abs(bonusDice) + 1 }, digit);
    const units = digit();
    const candidates = tens.map((t) => t * 10 + units || 100);
    const used = bonusDice >= 0 ? Math.min(...candidates) : Math.max(...candidates);
    const result = isSanity
      ? (used <= value && used !== 100 ? { level: 'positive' as const, label: '成功' as const } : { level: 'negative' as const, label: '失敗' as const })
      : judgeSkill(value, used);
    const isPassed = isSanity ? result.level === 'positive' : LABELS.indexOf(result.label) >= LABELS.indexOf(REQUIRED[difficulty]);
    const isZero = (expression: string) => expression.replace(/\s+/g, '') === '0';
    // 兩個算式都要合法（沒擲到的那個也檢查）
    rollExpression(successAdjust);
    rollExpression(failureAdjust);
    const adjustExpression = (isPassed ? successAdjust : failureAdjust).trim();
    const adjustOutcome = isZero(successAdjust) && isZero(failureAdjust) ? null : rollExpression(adjustExpression);
    const adjustment = adjustOutcome && {
      success: successAdjust.trim(), failure: failureAdjust.trim(), expression: adjustExpression,
      total: adjustOutcome.total, terms: adjustOutcome.terms,
    };
    return addRoll({
      rollerId, isHidden: body.isHidden === true, purpose: 'skill', expression: '1d100',
      diceValues: candidates, keptValues: [used], total: used, characterId: character.id,
      skillId, skillName: name, target: value, difficulty, bonusDice,
      resultLevel: result.level, resultLabel: result.label,
      isPassed,
      detail: { percentile: { tens, units }, ...(adjustment ? { adjustment } : {}) },
    });
  }

  // 暗骰：不是自己擲的、自己也不是 GM，看不到數值（照 server viewRoll）
  const viewRoll = (row: StoredRoll) =>
    row.isHidden && row.rollerId !== viewer && viewer !== GM_ID
      ? { ...row, expression: null, diceValues: null, keptValues: null, total: null, skillName: null,
          target: null, resultLevel: null, resultLabel: null, isPassed: null, detail: null }
      : row;

  // ---------- 備忘錄 ----------
  let note = { content: '', updatedAt: null as string | null };

  // ---------- 房間狀態 ----------
  const memberOf = (userId: string, index: number) => {
    const character = characters.get(userId);
    const summary = character ? summaryOf(character) : null;
    return {
      userId,
      characterId: character?.id ?? null,
      isReady: userId !== GM_ID,
      joinedAt: at(-5 + index),
      occupation: character?.occupation ?? null,
      hp: summary?.hp ?? null,
      san: summary?.san ?? null,
      displayName: userId === GM_ID ? '預覽 GM' : PLAYER_NAMES[PLAYER_IDS.indexOf(userId)],
      avatarUrl: null,
      characterName: character?.name ?? null,
      characterPortraitUrl: character?.portraitUrl ?? null,
    };
  };
  const snapshot = (): RoomStateSnapshot => ({
    room: {
      id: ROOM_ID,
      roomCode: PREVIEW_ROOM_CODE,
      gmId: GM_ID,
      scriptId: SCRIPT_ID,
      ruleSystem: script.ruleSystem,
      maxPlayers: Math.max(script.playerMax ?? 4, PLAYER_IDS.length),
      scheduledAt: null,
      isPublic: false,
      status,
      settings: { ...settings },
      ...texts,
      version,
      createdAt: at(-10),
    } as RoomStateSnapshot['room'],
    members: [GM_ID, ...PLAYER_IDS].map(memberOf),
    departedMembers: [],
    currentUserId: viewer,
    eligibleCharacterIds: [],
    script: {
      id: SCRIPT_ID,
      ownerId: GM_ID,
      title: script.title,
      ruleSystem: script.ruleSystem,
      category: script.category,
      synopsis: script.synopsis,
      coverUrl: script.coverUrl,
      tags: script.tags,
      playerMin: script.playerMin,
      playerMax: script.playerMax,
      estimatedHoursMin: script.estimatedHoursMin,
      estimatedHoursMax: script.estimatedHoursMax,
      sceneCount: backgrounds.length,
      status: 'in-progress',
      createdAt: at(-60),
      updatedAt: at(-10),
    },
    version,
  });

  // ---------- 場景 ----------
  function recentSpeakers(sceneId: string | null) {
    const picked: StoredMessage[] = [];
    let npc = 0;
    const players = new Set<string>();
    for (const message of [...messages].reverse()) {
      if (message.channel !== 'main' || message.deleted || message.sceneId !== sceneId) continue;
      if (message.speakerNpcId) {
        if (npc === 0) { npc = 1; picked.push(message); }
      } else if (message.senderId !== GM_ID && !players.has(message.senderId) && players.size < 2) {
        players.add(message.senderId);
        picked.push(message);
      }
    }
    return picked.reverse().map(({ id, senderId, speakerNpcId, speakerName }) => ({ id, senderId, speakerNpcId, speakerName }));
  }
  function sceneFor(userId: string) {
    const sceneId = locations.get(userId) ?? null;
    const overlay = overlayOf(sceneId);
    const base = {
      backgroundAssetId: sceneId,
      caption: sceneName(sceneId).slice(0, 50),
      shownPortraitIds: overlay.portraits,
      shownPropId: overlay.prop,
      speakers: recentSpeakers(sceneId),
    };
    if (userId === GM_ID) {
      return {
        ...base,
        memberScenes: PLAYER_IDS.map((id) => ({
          userId: id,
          backgroundAssetId: locations.get(id) ?? null,
          caption: sceneName(locations.get(id) ?? null).slice(0, 50),
          openSceneIds: [...(access.get(id) ?? [])],
        })),
      };
    }
    return {
      ...base,
      openScenes: (access.get(userId) ?? []).map((id) => ({ id, name: sceneName(id), isNew: !visited.get(userId)?.has(id) })),
    };
  }
  const assetList = (): RoomAsset[] => [
    ...(viewer === GM_ID ? backgrounds.map(({ id, name }) => ({ id, name, category: 'background' as const, uploaderId: null })) : []),
    ...[...uploads.values()].map(({ asset }) => asset).filter((asset) => viewer === GM_ID || asset.uploaderId === viewer),
  ];

  return {
    viewer,
    npcs,
    backgrounds,
    uploads,
    messages,
    get status() { return status; },
    set status(value) { status = value; },
    bump() { version += 1; },
    snapshot,
    settings,
    texts,
    characters,
    summaryOf,
    sceneFor,
    assetList,
    locations,
    access,
    visited,
    overlays,
    overlayOf,
    addMessage,
    toApi,
    rolls,
    freeRoll,
    skillRoll,
    viewRoll,
    get note() { return note; },
    set note(value) { note = value; },
    sceneName,
  };
}

type PreviewRoom = ReturnType<typeof createRoom>;

// ---------- 假的即時連線（取代 Socket.IO） ----------

type Listener = (...args: unknown[]) => void;

class PreviewSocket {
  connected = false;
  active = false;
  private readonly listeners = new Map<string, Set<Listener>>();

  constructor(readonly code: string, private readonly onlineIds: () => string[]) {}

  on(event: string, listener: Listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(listener);
    return this;
  }

  off(event: string, listener: Listener) {
    this.listeners.get(event)?.delete(listener);
    return this;
  }

  emit() {
    return this;
  }

  connect() {
    // 只有假遊戲房會連上；其他房號（例如 mock 的房間大廳）一直保持未連線，不會連到真的伺服器
    if (this.active || this.code !== PREVIEW_ROOM_CODE) return this;
    this.active = true;
    setTimeout(() => {
      if (!this.active) return;
      this.connected = true;
      this.fire('connect');
      this.fire('room.presence', this.onlineIds());
    }, 0);
    return this;
  }

  disconnect() {
    const wasConnected = this.connected;
    this.active = false;
    this.connected = false;
    if (wasConnected) this.fire('disconnect', 'io client disconnect');
    return this;
  }

  fire(event: string, ...args: unknown[]) {
    for (const listener of [...(this.listeners.get(event) ?? [])]) listener(...args);
  }
}

// ---------- 路由 ----------

function json(status: number, body: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function readBody(init: RequestInit | undefined): Promise<{ fields: Json; file: File | null }> {
  const body = init?.body;
  if (body instanceof FormData) {
    const fields: Json = {};
    let file: File | null = null;
    body.forEach((value, key) => {
      if (value instanceof File) file = value;
      else fields[key] = value;
    });
    return { fields, file };
  }
  if (typeof body === 'string' && body !== '') {
    try {
      return { fields: JSON.parse(body) as Json, file: null };
    } catch {
      throw new PreviewError(400, '資料格式不正確');
    }
  }
  return { fields: {}, file: null };
}

export async function installFakeBackend(): Promise<void> {
  const viewer = new URLSearchParams(window.location.search).get('view') === 'pl' ? PLAYER_IDS[0] : GM_ID;
  const loaders = Object.values(FIXTURES);
  const script = await loaders[Math.floor(Math.random() * loaders.length)]();
  const room: PreviewRoom = createRoom(script, viewer);
  const sockets = new Set<PreviewSocket>();
  const onlineIds = () => [GM_ID, ...PLAYER_IDS];

  const broadcast = (event: unknown) => {
    setTimeout(() => {
      for (const socket of sockets) if (socket.connected && socket.code === PREVIEW_ROOM_CODE) socket.fire('room.event', event);
    }, 0);
  };
  const changed = () => {
    room.bump();
    const { version, room: { roomCode, status } } = room.snapshot();
    broadcast({ type: 'room.updated', version, payload: { roomCode, status } });
  };
  const notifyMessage = (type: 'message.created' | 'message.updated' | 'message.deleted', message: StoredMessage) => {
    if (message.channel === 'whisper' && viewer !== message.senderId && viewer !== message.recipientId) return;
    const scene = type === 'message.created' && message.channel === 'main'
      ? { isSameScene: message.sceneId === (room.locations.get(viewer) ?? null) }
      : {};
    broadcast({ type, version: 0, payload: room.toApi(message), ...scene });
  };
  const isGm = viewer === GM_ID;
  const requireGm = () => {
    if (!isGm) throw new PreviewError(403, '只有 GM 可以這樣做');
  };
  const findMessage = (id: string) => {
    const message = room.messages.find((item) => item.id === id);
    if (!message) throw new PreviewError(404, '找不到訊息');
    return message;
  };
  const canSee = (message: StoredMessage) =>
    message.channel !== 'whisper' || message.senderId === viewer || message.recipientId === viewer;

  async function route(method: string, path: string, query: URLSearchParams, init: RequestInit | undefined): Promise<Response> {
    const rest = path.slice(ROOM_PREFIX.length);
    const { fields, file } = method === 'GET' ? { fields: {} as Json, file: null } : await readBody(init);
    let m: RegExpExecArray | null;

    // 房間
    if (method === 'GET' && rest === '/state') return json(200, room.snapshot());
    if (method === 'PATCH' && rest === '/settings') {
      requireGm();
      Object.assign(room.settings, (fields.settings ?? {}) as Json);
      changed();
      return json(200, { ok: true });
    }
    if (method === 'PATCH' && (rest === '/announcement' || rest === '/guide')) {
      requireGm();
      const body = typeof fields.body === 'string' && fields.body.trim() !== '' ? fields.body : null;
      if (rest === '/guide') room.texts.guide = body;
      else {
        room.texts.announcement = body;
        room.texts.announcementUpdatedAt = body ? new Date().toISOString() : null;
      }
      changed();
      return json(200, { ok: true });
    }
    if (method === 'POST' && (rest === '/leave' || rest === '/disband')) {
      room.status = 'ended';
      changed();
      return json(200, { ok: true });
    }
    if ((m = /^\/members\/([^/]+)\/character(\/summary)?$/.exec(rest)) && method === 'GET') {
      const character = room.characters.get(decodeURIComponent(m[1]));
      if (!character) throw new PreviewError(404, '尚未選擇角色');
      return json(200, m[2] ? room.summaryOf(character) : character);
    }
    if ((m = /^\/members\/([^/]+)\/stats$/.exec(rest)) && method === 'PATCH') {
      const target = decodeURIComponent(m[1]);
      if (!isGm && target !== viewer) throw new PreviewError(403, '無法修改其他玩家的角色');
      const character = room.characters.get(target);
      if (!character) throw new PreviewError(404, '尚未選擇角色');
      const data = normalizeRuleData(character.ruleData);
      const status = { HP: 'hp', MP: 'mp', SAN: 'san', 幸運: 'luck' } as const;
      for (const [key, value] of Object.entries((fields.changes ?? {}) as Record<string, number>)) {
        if (!Number.isSafeInteger(value)) throw new PreviewError(400, '數值必須為整數');
        if (key in status) data.status[status[key as keyof typeof status]] = value;
        else if ((ATTRIBUTE_KEYS as readonly string[]).includes(key) && key !== 'LUCK') {
          if (!isGm) throw new PreviewError(403, '玩家只能修改目前狀態');
          data.attributes[key as AttributeKey].adjustment = value - data.attributes[key as AttributeKey].initial;
        } else throw new PreviewError(400, '包含不支援的數值');
      }
      room.characters.set(target, { ...character, ruleData: data as unknown as Json, updatedAt: new Date().toISOString() });
      changed();
      return json(200, { ok: true });
    }

    // 場景
    if (method === 'GET' && rest === '/scene') return json(200, room.sceneFor(viewer));
    if (method === 'PATCH' && rest === '/scene') {
      requireGm();
      const assetId = String(fields.assetId ?? '');
      const action = fields.action;
      if (action === 'background') {
        if (!room.backgrounds.some((item) => item.id === assetId) && room.uploads.get(assetId)?.asset.category !== 'background') {
          throw new PreviewError(404, '找不到素材');
        }
        room.locations.set(GM_ID, assetId);
      } else {
        const asset = room.uploads.get(assetId)?.asset;
        if (!asset || asset.category === 'background') throw new PreviewError(404, '找不到素材');
        const sceneId = room.locations.get(GM_ID) ?? null;
        if (!sceneId) throw new PreviewError(409, '請先選擇場景');
        const overlay = room.overlayOf(sceneId);
        const portraits = overlay.portraits.filter((id) => id !== assetId);
        room.overlays.set(sceneId, asset.category === 'portrait'
          ? { ...overlay, portraits: action === 'show' ? [...portraits, assetId].slice(-3) : portraits }
          : { ...overlay, prop: action === 'show' ? assetId : overlay.prop === assetId ? null : overlay.prop });
      }
      changed();
      return json(204, undefined);
    }
    if (method === 'PATCH' && rest === '/scene/access') {
      requireGm();
      const assetId = String(fields.assetId ?? '');
      const playerIds = Array.isArray(fields.playerIds) ? (fields.playerIds as string[]) : [];
      if (playerIds.length === 0) throw new PreviewError(400, '請至少選擇一位玩家');
      for (const id of playerIds) {
        const others = (room.access.get(id) ?? []).filter((item) => item !== assetId);
        room.access.set(id, fields.isOpen === true ? [...others, assetId] : others);
        if (fields.isOpen === true) room.visited.get(id)?.delete(assetId);
      }
      changed();
      return json(204, undefined);
    }
    if (method === 'PATCH' && rest === '/scene/me') {
      if (isGm) throw new PreviewError(403, '只有玩家可以這樣做');
      const assetId = String(fields.assetId ?? '');
      if (!(room.access.get(viewer) ?? []).includes(assetId)) throw new PreviewError(403, '這個場景還沒有開放');
      room.locations.set(viewer, assetId);
      room.visited.get(viewer)?.add(assetId);
      changed();
      return json(204, undefined);
    }
    if (method === 'GET' && rest === '/assets') return json(200, room.assetList());
    if (method === 'POST' && rest === '/assets') {
      if (!isGm && room.settings.disallowPlayerUploads) throw new PreviewError(403, 'GM 關閉了玩家上傳');
      if (!file) throw new PreviewError(400, '請選擇圖片');
      const category = (['background', 'portrait', 'prop'] as const).find((item) => item === fields.category) ?? 'background';
      const asset: RoomAsset = { id: crypto.randomUUID(), name: (file as File).name.replace(/\.[^.]+$/, '').slice(0, 50), category, uploaderId: viewer };
      room.uploads.set(asset.id, { asset, url: URL.createObjectURL(file) });
      changed();
      return json(201, asset);
    }
    if ((m = /^\/assets\/([^/]+)$/.exec(rest)) && method === 'DELETE') {
      const id = decodeURIComponent(m[1]);
      const upload = room.uploads.get(id);
      if (!upload) throw new PreviewError(404, '找不到素材');
      if (!isGm && upload.asset.uploaderId !== viewer) throw new PreviewError(403, '只能刪除自己上傳的素材');
      room.uploads.delete(id);
      changed();
      return json(204, undefined);
    }

    // 聊天
    if (method === 'GET' && rest === '/messages/speakers') {
      requireGm();
      return json(200, room.npcs);
    }
    if (method === 'GET' && rest === '/messages') {
      const channel = query.get('channel') ?? 'main';
      const participants = query.get('participants')?.split(',') ?? null;
      const before = query.get('before');
      let list = room.messages.filter((message) => message.channel === channel && canSee(message) &&
        (!participants || (participants.includes(message.senderId) && participants.includes(message.recipientId ?? ''))));
      if (before) {
        const index = list.findIndex((message) => message.id === before);
        list = index >= 0 ? list.slice(0, index) : [];
      }
      return json(200, list.slice(-50).map(room.toApi));
    }
    if (method === 'POST' && rest === '/messages') {
      const channel = (['main', 'ooc', 'whisper', 'clue'] as const).find((item) => item === fields.channel);
      const body = typeof fields.body === 'string' ? fields.body.trim() : '';
      if (!channel || (body === '' && !file)) throw new PreviewError(400, '訊息不能是空的');
      if (channel === 'whisper' && typeof fields.recipientId !== 'string') throw new PreviewError(400, '請選擇私訊對象');
      if (fields.speakerNpcId && !isGm) throw new PreviewError(403, '只有 GM 可以用 NPC 發言');
      const message = room.addMessage({
        senderId: viewer,
        channel,
        body,
        recipientId: channel === 'whisper' ? String(fields.recipientId) : null,
        speakerNpcId: typeof fields.speakerNpcId === 'string' ? fields.speakerNpcId : null,
        imageUrl: file ? URL.createObjectURL(file) : null,
      });
      notifyMessage('message.created', message);
      return json(201, room.toApi(message));
    }
    if ((m = /^\/messages\/([^/]+)$/.exec(rest)) && (method === 'PATCH' || method === 'DELETE')) {
      const message = findMessage(decodeURIComponent(m[1]));
      if (message.deleted) throw new PreviewError(400, '訊息已經刪除了');
      if (method === 'PATCH') {
        if (message.senderId !== viewer) throw new PreviewError(403, '只能編輯自己的訊息');
        const body = typeof fields.body === 'string' ? fields.body.trim() : '';
        if (body === '') throw new PreviewError(400, '訊息不能是空的');
        message.body = body;
        if (fields.removeImage === true) {
          message.hasImage = false;
          message.imageUrl = null;
        }
        message.editedAt = new Date().toISOString();
        notifyMessage('message.updated', message);
      } else {
        if (message.senderId !== viewer && !isGm) throw new PreviewError(403, '只能刪除自己的訊息');
        Object.assign(message, { deleted: true, body: '', hasImage: false, imageUrl: null });
        notifyMessage('message.deleted', message);
      }
      return json(200, room.toApi(message));
    }
    if (method === 'GET' && rest === '/whisper-threads') {
      const threads = new Map<string, StoredMessage>();
      for (const message of room.messages) {
        if (message.channel !== 'whisper' || !canSee(message)) continue;
        threads.set([message.senderId, message.recipientId].sort().join(','), message);
      }
      return json(200, [...threads].map(([key, message]) => ({ participantIds: key.split(','), lastMessage: room.toApi(message) })));
    }

    // 擲骰
    if (method === 'GET' && rest === '/dice-rolls') return json(200, room.rolls.slice(0, 50).map(room.viewRoll));
    if (method === 'POST' && rest === '/dice-rolls') {
      const row = room.freeRoll(viewer, String(fields.expression ?? ''), fields.isHidden === true);
      broadcast({ type: 'dice.rolled', version: 0, payload: room.viewRoll(row) });
      return json(201, room.viewRoll(row));
    }
    if (method === 'POST' && rest === '/dice-rolls/batch') {
      const rounds = Number(fields.rounds);
      if (!Number.isInteger(rounds) || rounds < 1 || rounds > 50) throw new PreviewError(400, '請輸入算式及 1 到 50 次擲骰');
      const batchId = crypto.randomUUID();
      const rows = Array.from({ length: rounds }, (_, index) => {
        const row = room.freeRoll(viewer, String(fields.expression ?? ''), fields.isHidden === true);
        row.detail = { ...(row.detail as Json), batchId, batchIndex: index, batchCount: rounds };
        return row;
      });
      for (const row of rows) broadcast({ type: 'dice.rolled', version: 0, payload: room.viewRoll(row) });
      return json(201, rows.map(room.viewRoll));
    }
    if (method === 'POST' && rest === '/skill-checks') {
      const row = room.skillRoll(viewer, fields);
      broadcast({ type: 'dice.rolled', version: 0, payload: room.viewRoll(row) });
      return json(201, room.viewRoll(row));
    }

    // 備忘錄
    if (rest === '/notes/me' && method === 'GET') return json(200, room.note);
    if (rest === '/notes/me' && method === 'PUT') {
      room.note = { content: String(fields.content ?? ''), updatedAt: new Date().toISOString() };
      return json(200, room.note);
    }

    // 匯出團錄
    if (method === 'GET' && rest === '/session-log') return json(200, sessionLog(room, query));

    throw new PreviewError(404, '預覽模式不支援這個操作');
  }

  function sessionLog(current: PreviewRoom, query: URLSearchParams): SessionLog {
    const includes = (query.get('include') ?? '').split(',');
    const state = current.snapshot();
    const nameOf = (userId: string) => {
      const member = state.members.find((item) => item.userId === userId);
      return member?.characterName ?? member?.displayName ?? '';
    };
    const messages = current.messages.filter((message) => !message.deleted && current.toApi(message) &&
      (message.channel === 'main' || message.channel === 'clue' ||
        (message.channel === 'ooc' && includes.includes('ooc')) ||
        (message.channel === 'whisper' && includes.includes('whisper') && canSee(message))));
    return {
      roomCode: PREVIEW_ROOM_CODE,
      scriptTitle: state.script?.title ?? null,
      ruleSystem: state.room.ruleSystem,
      exportedAt: new Date().toISOString(),
      members: state.members.map((member) => ({
        role: member.userId === GM_ID ? 'gm' : 'pl',
        displayName: member.displayName,
        characterName: member.characterName,
        occupation: member.occupation,
        hp: member.hp,
        san: member.san,
      })),
      entries: [
        ...messages.map((message) => ({
          kind: 'message' as const,
          channel: message.channel,
          speakerName: message.speakerName ?? nameOf(message.senderId),
          isNpc: Boolean(message.speakerNpcId),
          recipientName: message.recipientId ? nameOf(message.recipientId) : null,
          body: message.body,
          hasImage: message.hasImage,
          isEdited: message.editedAt !== null,
          createdAt: message.createdAt,
        })),
        ...current.rolls.map((row) => {
          const view = current.viewRoll(row);
          return {
            kind: 'roll' as const,
            rollerName: nameOf(row.rollerId),
            isHidden: row.isHidden,
            result: view.total === null ? null : {
              expression: row.expression,
              diceValues: row.diceValues,
              total: row.total,
              skillName: row.skillName,
              target: row.target,
              difficulty: row.difficulty,
              bonusDice: row.bonusDice,
              resultLabel: row.resultLabel,
            },
            createdAt: row.createdAt,
          };
        }),
      ].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      note: includes.includes('note') ? current.note.content : null,
    };
  }

  // 圖片網址：假房間的素材、聊天附圖、NPC 發言圖換成實際的圖片
  function imageUrl(url: string): string {
    if (!url.startsWith(ROOM_PREFIX)) return url;
    const rest = url.slice(ROOM_PREFIX.length);
    let m: RegExpExecArray | null;
    if ((m = /^\/assets\/([^/]+)\/file$/.exec(rest))) {
      const id = decodeURIComponent(m[1]);
      return room.backgrounds.find((item) => item.id === id)?.imageUrl ?? room.uploads.get(id)?.url ?? '';
    }
    if ((m = /^\/messages\/([^/]+)\/(image|speaker-image)$/.exec(rest))) {
      const message = room.messages.find((item) => item.id === decodeURIComponent(m![1]));
      if (m[2] === 'image') return message?.imageUrl ?? '';
      return room.npcs.find((npc) => npc.id === message?.speakerNpcId)?.imageUrl ?? '';
    }
    if (rest === '/cover') return room.snapshot().script?.coverUrl ?? '';
    return url;
  }

  // 攔下所有 /api/ 請求：假房間的由上面回答，其他一律回 404，不會送到真的伺服器
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) return realFetch(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    try {
      if (!url.pathname.startsWith(`${ROOM_PREFIX}/`)) throw new PreviewError(404, '預覽模式不支援這個操作');
      return await route(method, url.pathname, url.searchParams, init);
    } catch (error) {
      if (!(error instanceof PreviewError)) throw error;
      if (error.status === 404) console.warn(`[預覽模式] 沒有處理 ${method} ${url.pathname}`);
      return json(error.status, { error: { code: 'preview', message: error.message } });
    }
  };

  previewBackend.hooks = {
    handles: (path) => path.startsWith(`${ROOM_PREFIX}/`),
    imageUrl,
    socket: (code) => {
      const socket = new PreviewSocket(code, onlineIds);
      sockets.add(socket);
      return socket;
    },
  };
}

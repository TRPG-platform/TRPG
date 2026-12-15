import type { Character, CharacterListItem, CharacterSummary, Room, Script, ScriptApiSummary, User } from '@takoyaki/shared';
import { dataSource, readData } from './index';
import { listMyCharacters } from './characters';
import { mockCharacters } from './mockCharacters';
import { DEFAULT_GUIDE } from './roomGuide';
import { mockScripts } from './scripts';
import { kickRoomMember, loadRoomState, updateRoomScript, updateRoomText, type RoomStateSnapshot } from './roomState';

// 房間大廳（room-lobby，TV-5／TV-6）的資料。
// api 模式由 GET /api/v1/rooms/:roomCode/state 回傳完整房間狀態（room-realtime「Server-authoritative state with versions」），
// 大廳頁面再訂閱即時狀態（roomState.ts 的 subscribeRoomState）。

type RoomMember = Room['members'][number];

/** 大廳成員：房間成員狀態，加上顯示用的使用者名稱與頭像。 */
export type LobbyMember = RoomMember &
  Pick<User, 'displayName' | 'avatarUrl'> & {
    /**
     * 這位成員選的角色名字，PL 大廳玩家列表顯示用；還沒選角色是 null。
     */
    characterName: string | null;
    /** 這位成員選的角色立繪，PL 大廳玩家列表的頭像；還沒選角色或沒有立繪是 null。 */
    characterPortraitUrl: string | null;
    presenceKnown?: boolean;
  };

/** GM 公告（room-lobby「GM announcement」）：最多 1000 字純文字。 */
export interface LobbyAnnouncement {
  body: string;
  /** ISO 8601，最後編輯時間。 */
  updatedAt: string | null;
}

/** 團務須知（試做）：GM 編輯的房間規範，內容格式見 roomGuide.ts。 */
export interface LobbyGuide {
  body: string;
  /** ISO 8601，最後編輯時間。 */
  updatedAt: string | null;
}

/** 房間大廳畫面需要的完整狀態。 */
export interface RoomLobbyState {
  /**
   * scriptId：GM 還沒選劇本時是 null（在大廳裡選劇本）。
   * TODO：shared 的 Room.scriptId 目前是 string，先在這裡放寬；要改 shared 型別需全組討論。
   */
  room: Omit<Room, 'members' | 'scriptId'> & { scriptId: string | null; members: LobbyMember[] };
  /** GM 還沒選劇本時是 null。 */
  script: Script | ScriptApiSummary | null;
  /** 目前登入的使用者。 */
  currentUserId: string;
  announcement: LobbyAnnouncement | null;
  /** 團務須知；GM 清空後是 null。 */
  guide: LobbyGuide | null;
  /** 規則全名，例如 Call of Cthulhu。TODO：之後改由規則模組提供。 */
  ruleName: string;
  /** 玩法：劇本類型（調查劇本／冒險劇本／其他），沒有劇本或沒填時是「—」。 */
  playStyle: string;
}

const mockRoomLobby: RoomLobbyState = {
  room: {
    id: 'room-a7f3k9',
    roomCode: 'A7F3K9',
    gmId: 'user-gm',
    // 試做：剛建立的房間還沒選劇本，由 GM 在大廳裡選；玩家都還沒準備（沒有劇本不能準備）
    scriptId: null,
    ruleSystem: 'CoC 7e',
    // 試做：一團最多 10 位玩家（GM 大廳左右交錯排列）；假資料先放 7 位玩家，看未滿人數時的樣子
    maxPlayers: 10,
    // 台灣時間 2026-11-21（六）20:00
    scheduledAt: '2026-11-21T12:00:00Z',
    status: 'waiting',
    settings: {
      disallowExistingCharacters: true,
      disallowPlayerUploads: true,
      allowGmToPlayerWhispers: true,
      allowPlayerToPlayerWhispers: true,
      enableEffects: true,
    },
    members: [
      {
        userId: 'user-gm',
        displayName: '投沒透',
        avatarUrl: null,
        characterId: null,
        characterName: null,
        characterPortraitUrl: null,
        isReady: false,
        isOnline: true,
      },
      {
        userId: 'user-pl-1',
        displayName: '波太透',
        avatarUrl: null,
        characterId: 'character-1',
        characterName: '艾德溫',
        characterPortraitUrl: '/mock-portraits/a.svg',
        isReady: false,
        isOnline: true,
      },
      {
        userId: 'user-pl-2',
        displayName: '斯卓貝瑞',
        avatarUrl: null,
        characterId: 'character-2',
        characterName: '莉莉安',
        characterPortraitUrl: '/mock-portraits/b.svg',
        isReady: false,
        isOnline: true,
      },
      {
        userId: 'user-pl-3',
        displayName: '補路貝瑞',
        avatarUrl: null,
        characterId: 'character-3',
        characterName: '老約翰',
        characterPortraitUrl: '/mock-portraits/c.svg',
        isReady: false,
        isOnline: true,
      },
      {
        userId: 'user-pl-4',
        displayName: '藍莓派',
        avatarUrl: null,
        characterId: 'character-4',
        characterName: '湯瑪斯',
        characterPortraitUrl: '/mock-portraits/d.svg',
        isReady: false,
        isOnline: true,
      },
      // 試做：多放幾位玩家，看 GM 大廳左右交錯的排版和長名稱
      {
        userId: 'user-pl-5',
        displayName: '草莓塔',
        avatarUrl: null,
        characterId: 'character-5',
        characterName: '來自阿卡姆的私家偵探兼業餘考古學家亞瑟',
        characterPortraitUrl: '/mock-portraits/e.svg',
        isReady: false,
        isOnline: true,
      },
      {
        userId: 'user-pl-6',
        displayName: '芒果冰',
        avatarUrl: null,
        characterId: 'character-6',
        characterName: 'Professor Montgomery',
        characterPortraitUrl: '/mock-portraits/f.svg',
        isReady: false,
        isOnline: true,
      },
      {
        userId: 'user-pl-7',
        displayName: '抹茶捲',
        avatarUrl: null,
        characterId: null,
        characterName: null,
        characterPortraitUrl: null,
        isReady: false,
        isOnline: true,
      },
    ],
  },
  script: null,
  currentUserId: 'user-gm',
  announcement: {
    body: [
      '各位好！',
      '這將是一場 CoC 7 版的文字團，預計 11/21（六）20:00 開始。',
      '',
      '開團前的小小準備',
      '',
      '01  確認角色卡與背景故事',
      '02  閱讀團務須知和安全共識',
      '03  準備耳機、點心和飲料',
    ].join('\n'),
    // 台灣時間 11/12 18:32
    updatedAt: '2026-11-12T10:32:00Z',
  },
  guide: { body: DEFAULT_GUIDE, updatedAt: '2026-11-12T10:32:00Z' },
  ruleName: 'Call of Cthulhu',
  playStyle: '調查劇本',
};

/** 假資料模式下要模擬哪一種視角。正式版由伺服器依登入身分回傳，不需要這個參數。 */
export type MockViewer = 'gm' | 'pl';

/** PL 視角（TV-5）：目前使用者是第 4 位玩家，剛用邀請連結進來，還沒選角色。 */
const MOCK_PL_USER_ID = 'user-pl-4';

/** API 僅提供玩家可見的劇本摘要，不包含劇本正文。 */
export function lobbyFromSnapshot(snapshot: RoomStateSnapshot): RoomLobbyState {
  const { room, members } = snapshot;
  return {
    room: { ...room, members: members.map((member) => ({
      ...member,
      isOnline: snapshot.onlineUserIds?.has(member.userId) ?? false,
      presenceKnown: snapshot.onlineUserIds !== undefined,
    })) },
    script: snapshot.script,
    currentUserId: snapshot.currentUserId,
    announcement: room.announcement ? { body: room.announcement, updatedAt: room.announcementUpdatedAt } : null,
    guide: room.guide ? { body: room.guide, updatedAt: null } : null,
    ruleName: room.ruleSystem,
    playStyle: snapshot.script?.category || '—',
  };
}

export function getRoomLobby(
  roomCode: string,
  signal?: AbortSignal,
  mockViewer: MockViewer = 'gm',
): Promise<RoomLobbyState> {
  if (dataSource === 'api') return loadRoomState(roomCode, signal).then(lobbyFromSnapshot);
  return readData(
    `/api/rooms/${encodeURIComponent(roomCode)}/state`,
    () => {
      const lobby = structuredClone(mockRoomLobby);
      lobby.room.roomCode = roomCode;
      if (mockViewer === 'pl') {
        lobby.currentUserId = MOCK_PL_USER_ID;
        const me = lobby.room.members.find((member) => member.userId === MOCK_PL_USER_ID);
        // 剛進房間的 PL 還沒選角色
        if (me)
          Object.assign(me, {
            characterId: null,
            characterName: null,
            characterPortraitUrl: null,
            isReady: false,
          });
        // PL 是拿 GM 複製的邀請連結進來的，這時 GM 已經選好劇本（假資料用「白雪之下」）
        if (!lobby.script) {
          const script =
            mockScripts.find((item) => item.id === 'script-under-snow') ?? mockScripts[0];
          lobby.script = structuredClone(script);
          lobby.room.scriptId = script.id;
          lobby.room.ruleSystem = script.ruleSystem;
        }
      }
      return lobby;
    },
    signal,
  );
}

/**
 * GM 選擇或更換房間劇本（試做）。已經有劇本、而且有玩家按了準備時不能更換。
 * mock 模式：記在這個分頁的記憶體裡，離開大廳再回來（例如預覽房間後返回）劇本還在；重新整理會清掉。
 * api 模式：PATCH /api/v1/rooms/:roomCode/script，伺服器做同樣的檢查。
 */
export async function setRoomScript(roomCode: string, script: Script | ScriptApiSummary): Promise<void> {
  if (dataSource !== 'mock') {
    await updateRoomScript(roomCode, script.id);
    return;
  }
  const { room } = mockRoomLobby;
  const hasReadyPlayers = room.members.some(
    (member) => member.userId !== room.gmId && member.isReady,
  );
  if (mockRoomLobby.script && hasReadyPlayers) {
    throw new Error('已有玩家準備，不能更換劇本。');
  }
  mockRoomLobby.script = structuredClone(script);
  room.scriptId = script.id;
  room.ruleSystem = script.ruleSystem;
}

/**
 * GM 發布、修改或清除公告（room-lobby「GM announcement」：最多 1000 字）。
 * 傳 null 代表清除。mock 模式記在這個分頁的記憶體裡，重新整理會回到原本的假資料。
 * api 模式：PATCH /api/v1/rooms/:roomCode/announcement。
 */
export async function setRoomAnnouncement(
  roomCode: string,
  announcement: LobbyAnnouncement | null,
): Promise<void> {
  if (dataSource !== 'mock') {
    await updateRoomText(roomCode, 'announcement', announcement?.body ?? null);
    return;
  }
  mockRoomLobby.announcement = structuredClone(announcement);
}

/**
 * GM 修改或清空團務須知（試做）。傳 null 代表清空。
 * mock 模式記在這個分頁的記憶體裡，重新整理會回到預設內容。
 * api 模式：PATCH /api/v1/rooms/:roomCode/guide，PL 從房間狀態讀到同一份內容。
 */
export async function setRoomGuide(roomCode: string, guide: LobbyGuide | null): Promise<void> {
  if (dataSource !== 'mock') {
    await updateRoomText(roomCode, 'guide', guide?.body ?? null);
    return;
  }
  mockRoomLobby.guide = structuredClone(guide);
}

/** GM 踢除玩家（room-lobby「Remove a player」）。mock 模式從記憶體裡的成員移除。 */
export async function kickPlayer(roomCode: string, userId: string): Promise<void> {
  if (dataSource !== 'mock') {
    await kickRoomMember(roomCode, userId);
    return;
  }
  const { room } = mockRoomLobby;
  room.members = room.members.filter((member) => member.userId !== userId);
}

/** 假資料模式下，是否要模擬其他玩家陸續按下準備（只有 mock 模式會用到）。 */
export const isMockData = dataSource === 'mock';

/**
 * 只給 mock 模式用：模擬下一位還沒準備的玩家按下準備，回傳更新後的成員；全部都準備好時回傳 null。
 * 正式版由即時事件 member.ready 通知，不需要這個函式。
 */
export function mockReadyNextPlayer(): RoomLobbyState['room']['members'] | null {
  const { room } = mockRoomLobby;
  const next = room.members.find(
    (member) => member.userId !== room.gmId && member.characterId !== null && !member.isReady,
  );
  if (!next) return null;
  next.isReady = true;
  return structuredClone(room.members);
}

/**
 * 大廳角色選擇用的角色摘要。
 * api 模式：HP、SAN、簡介來自 GET /api/v1/characters/:id/summary。
 */
export type LobbyCharacter = Pick<Character, 'id' | 'name' | 'occupation' | 'portraitUrl'> & {
  /** HP、SAN 讀不到摘要時是 null，畫面顯示「—」，角色仍可選。 */
  hp: number | null;
  hpMax: number | null;
  san: number | null;
  sanMax: number | null;
  summary: string;
  /** 正在其他房間（或這間房間）使用時的房號（#151）；大廳剛建立的角色沒有這個欄位。 */
  inUseRoomCode?: string | null;
};

const mockMyCharacters: LobbyCharacter[] = [
  {
    id: 'character-strawberry',
    name: '斯卓貝瑞',
    occupation: '考古學家',
    portraitUrl: '/mock-portraits/d.svg',
    hp: 50,
    hpMax: 50,
    san: 70,
    sanMax: 73,
    summary:
      '身高162公分，21歲，大學生，專攻考古學。\n\n對於古書與失落文明有著近乎執著的熱情，隨身攜帶考古學教授留給自己的羊皮筆記本，上頭記錄了教授過去曾親眼見到的失落遺跡。',
  },
  {
    id: 'character-banana',
    name: '芭娜娜',
    // mock：芭娜娜被選在別的房間（L3W8N6），用來看角色庫「使用中」的樣子
    inUseRoomCode: 'L3W8N6',
    occupation: '傭兵',
    portraitUrl: '/mock-portraits/c.svg',
    hp: 73,
    hpMax: 82,
    san: 63,
    sanMax: 70,
    summary:
      '身高182公分，29歲，職業雇傭兵。\n人狠話不多，能神不知鬼不覺的抹掉目標的脖子，在三年前，他的師父，人稱雇傭兵界的二把手，成為了他人的目標，死在了那個雨夜，從此，他不再接受委託，決心為復仇而活。',
  },
  {
    id: 'character-granny',
    name: '阿婆',
    occupation: '小說家',
    portraitUrl: '/mock-portraits/f.svg',
    hp: 49,
    hpMax: 54,
    san: 71,
    sanMax: 75,
    summary:
      '身高179公分，27歲，沒什麼代表作的三流小說家。\n在他出道之際，手握好作品的他本來能有大紅大紫的機會，卻因為出版社內部操作，他的作品出版了，卻掛了其他作家的名字。',
  },
  {
    id: 'character-crawler',
    name: '爬爬牙',
    occupation: '警察',
    portraitUrl: '/mock-portraits/e.svg',
    hp: 65,
    hpMax: 65,
    san: 40,
    sanMax: 40,
    summary:
      '身高185公分，34歲，重案組組長，因為被記了處分正在被迫休假。\n體格異常的好，在警署是泰山一樣的存在，卻也因為他衝動的個性，終究是犯下了不可挽回的錯誤。',
  },
];

/**
 * 讀取一個角色的完整角色卡（大廳「查看角色卡」用，只讀）。
 * mock：大廳的假角色沒有完整數值，借用角色卡頁的假資料（mockCharacters）的數值，
 * 名字、職業、簡介換成大廳這個角色的。所以 mock 下摘要卡和角色卡的 HP／SAN 可能不同，
 * 接上 API 後兩邊都來自同一個角色就會一致。
 */
export async function getLobbyCharacterSheet(
  characterId: string,
  signal?: AbortSignal,
): Promise<Character> {
  if (dataSource === 'mock') {
    // 在大廳「建立新角色」做的角色存在角色卡的假資料裡，直接用玩家填的內容
    const created = (await listMyCharacters(signal)).find(
      (character) => character.id === characterId,
    );
    if (created) return created;
  }
  return readData(
    `/api/v1/characters/${encodeURIComponent(characterId)}`,
    () => {
      const index = Math.max(
        mockMyCharacters.findIndex((character) => character.id === characterId),
        0,
      );
      const lobbyCharacter = mockMyCharacters[index];
      const source = structuredClone(mockCharacters[index % mockCharacters.length]);
      // 數值（屬性、技能、HP／SAN 上限）沿用借來的假資料，彼此才對得上；
      // 身分欄位清掉，避免和大廳角色的簡介矛盾（例如年齡、職業細節）
      const ruleData = source.ruleData as {
        identity?: Record<string, unknown>;
        backstory?: { intro: string };
      };
      if (ruleData.identity) {
        Object.assign(ruleData.identity, {
          occupationDetail: '',
          age: null,
          gender: '',
          birthplace: '',
          residence: '',
          era: '',
          appearance: '',
        });
      }
      if (ruleData.backstory) ruleData.backstory.intro = lobbyCharacter.summary;
      return {
        ...source,
        id: lobbyCharacter.id,
        name: lobbyCharacter.name,
        occupation: lobbyCharacter.occupation,
        portraitUrl: lobbyCharacter.portraitUrl,
      };
    },
    signal,
  );
}

/**
 * 目前使用者的角色清單（角色庫分頁）：列表帶使用中房號，HP、SAN、簡介讀各角色的摘要。
 * 某個角色的摘要讀不到時，那個角色照樣列出（名字、職業、肖像用列表的資料），HP、SAN 顯示「—」，
 * 不讓整個大廳讀取失敗。只有列表本身讀不到才算失敗。
 */
export async function getMyLobbyCharacters(signal?: AbortSignal): Promise<LobbyCharacter[]> {
  if (dataSource === 'mock') return structuredClone(mockMyCharacters);
  const items = await readData<CharacterListItem[]>('/api/v1/characters', () => [], signal);
  const results = await Promise.allSettled(
    items.map((item) =>
      readData<CharacterSummary>(
        `/api/v1/characters/${encodeURIComponent(item.id)}/summary`,
        () => {
          throw new Error('無法讀取角色摘要');
        },
        signal,
      ),
    ),
  );
  signal?.throwIfAborted();
  return items.map((item, index): LobbyCharacter => {
    const result = results[index];
    const base = {
      id: item.id,
      name: item.name,
      occupation: item.occupation,
      portraitUrl: item.portraitUrl,
      inUseRoomCode: item.inUseRoomCode,
    };
    if (result.status === 'rejected') {
      return { ...base, hp: null, hpMax: null, san: null, sanMax: null, summary: '' };
    }
    const summary = result.value;
    return {
      ...base,
      hp: summary.hp.current,
      hpMax: summary.hp.max,
      san: summary.san.current,
      sanMax: summary.san.max,
      summary: summary.excerpt,
    };
  });
}

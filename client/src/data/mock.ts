import type {
  AdminLogEntry,
  AdminRoom,
  AdminUser,
  Character,
  Donation,
  Room,
  Script,
  SessionLog,
} from '@takoyaki/shared';

const updatedAt = '2026-11-22T13:30:00Z';

export const sampleScript: Script = {
  id: 'sample-script',
  ownerId: 'sample-gm',
  title: '夜行的圖書館',
  coverUrl: null,
  ruleSystem: 'CoC 7e',
  playerMin: 4,
  playerMax: 6,
  sceneCount: 6,
  estimatedHoursMin: null,
  estimatedHoursMax: null,
  tags: [],
  synopsis: '一場發生在圖書館的調查。',
  status: 'completed',
  updatedAt,
};

export const sampleCharacter: Character = {
  id: 'sample-character',
  ownerId: 'sample-player',
  name: '斯卓貝瑞',
  occupation: '考古學家',
  portraitUrl: null,
  ruleSystem: sampleScript.ruleSystem,
  ruleData: {},
  tags: [],
  updatedAt,
};

export const sampleRoom: Room = {
  id: 'sample-room',
  roomCode: 'A7F3K9',
  gmId: sampleScript.ownerId,
  scriptId: sampleScript.id,
  ruleSystem: sampleScript.ruleSystem,
  maxPlayers: sampleScript.playerMax,
  scheduledAt: null,
  status: 'waiting',
  settings: {
    disallowExistingCharacters: false,
    disallowPlayerUploads: false,
    allowGmToPlayerWhispers: true,
    allowPlayerToPlayerWhispers: true,
    enableEffects: true,
  },
  members: [
    { userId: sampleScript.ownerId, characterId: null, isReady: false, isOnline: true },
    {
      userId: sampleCharacter.ownerId,
      characterId: sampleCharacter.id,
      isReady: true,
      isOnline: true,
    },
  ],
};

/**
 * 贊助假資料（donate-payment）。結果頁用網址上的 id 切換四種狀態：
 * /donate/result/mock-paid、mock-failed、mock-pending；其他 id 是「找不到」。
 */
export const mockDonations: Donation[] = [
  {
    id: 'mock-paid',
    amount: 300,
    status: 'paid',
    paidAt: '2026-12-12T04:00:00Z',
    createdAt: '2026-12-12T03:59:00Z',
  },
  {
    id: 'mock-paid-earlier',
    amount: 100,
    status: 'paid',
    paidAt: '2026-12-10T04:00:00Z',
    createdAt: '2026-12-10T03:58:00Z',
  },
  {
    id: 'mock-failed',
    amount: 500,
    status: 'failed',
    paidAt: null,
    createdAt: '2026-12-11T05:00:00Z',
  },
  {
    id: 'mock-pending',
    amount: 100,
    status: 'pending',
    paidAt: null,
    createdAt: '2026-12-13T06:00:00Z',
  },
];

/** 匯出團錄（#226）：每一種紀錄各一筆；房號、匯出時間和勾選的內容由 data/sessionLog.ts 處理 */
export const sampleSessionLog: SessionLog = {
  roomCode: sampleRoom.roomCode,
  scriptTitle: sampleScript.title,
  ruleSystem: sampleScript.ruleSystem,
  exportedAt: updatedAt,
  members: [
    { role: 'gm', displayName: '投沒透', characterName: null, occupation: null, hp: null, san: null },
    {
      role: 'pl',
      displayName: '草莓',
      characterName: sampleCharacter.name,
      occupation: sampleCharacter.occupation,
      hp: { current: 9, max: 11 },
      san: { current: 58, max: 60 },
    },
  ],
  entries: [
    {
      kind: 'message', channel: 'main', speakerName: '投沒透', isNpc: false, recipientName: null,
      body: '圖書館的燈忽然全部熄滅。', hasImage: false, isEdited: false, createdAt: '2026-11-22T12:00:00Z',
    },
    {
      kind: 'message', channel: 'main', speakerName: sampleCharacter.name, isNpc: false, recipientName: null,
      body: '我拿出手電筒，\n照向聲音的方向。', hasImage: false, isEdited: true, createdAt: '2026-11-22T12:01:00Z',
    },
    {
      kind: 'roll', rollerName: sampleCharacter.name, isHidden: false, createdAt: '2026-11-22T12:02:00Z',
      result: {
        expression: '1d100', diceValues: [34, 74], total: 34, skillName: '偵查', target: 65, difficulty: 'hard',
        bonusDice: 1, resultLabel: '成功',
      },
    },
    {
      kind: 'roll', rollerName: '投沒透', isHidden: true, createdAt: '2026-11-22T12:03:00Z',
      result: {
        expression: '1d6+2', diceValues: [3], total: 5, skillName: null, target: null, difficulty: null,
        bonusDice: 0, resultLabel: null,
      },
    },
    { kind: 'roll', rollerName: '切裡', isHidden: true, createdAt: '2026-11-22T12:04:00Z', result: null },
    {
      kind: 'message', channel: 'main', speakerName: '圖書館員', isNpc: true, recipientName: null,
      body: '這裡已經閉館了。', hasImage: false, isEdited: false, createdAt: '2026-11-22T12:05:00Z',
    },
    {
      kind: 'message', channel: 'clue', speakerName: '投沒透', isNpc: false, recipientName: null,
      body: '破損書頁（疑似儀式）', hasImage: true, isEdited: false, createdAt: '2026-11-22T12:06:00Z',
    },
    {
      kind: 'message', channel: 'ooc', speakerName: '草莓', isNpc: false, recipientName: null,
      body: '等我一下，倒杯水。', hasImage: false, isEdited: false, createdAt: '2026-11-22T12:07:00Z',
    },
    {
      kind: 'message', channel: 'whisper', speakerName: '草莓', isNpc: false, recipientName: '投沒透',
      body: '我想偷偷把書頁收起來。', hasImage: false, isEdited: false, createdAt: '2026-11-22T12:08:00Z',
    },
  ],
  note: '借閱紀錄上少了一頁。\n明天再去問圖書館員。',
};

/**
 * 管理後台（#256）假資料。使用者有正常、已停權、管理員和沒有最後活動（—）；
 * 房間有超過 30 天沒有活動的和最近有活動的（以 2026-12-18 來看）。
 */
export const mockAdminUsers: AdminUser[] = [
  { id: 'mock-user-1', email: 'player@takoyaki.tw', displayName: '翎', createdAt: '2026-12-10T08:00:00Z', lastActiveAt: '2026-12-18T03:20:00Z', isAdmin: true, suspendedAt: null },
  { id: 'mock-user-2', email: '123456@gmail.com', displayName: '測試玩家', createdAt: '2026-12-05T02:00:00Z', lastActiveAt: '2026-12-17T12:00:00Z', isAdmin: false, suspendedAt: null },
  { id: 'mock-user-3', email: 'spam.bot@example.com', displayName: '洗版仔', createdAt: '2026-12-01T09:30:00Z', lastActiveAt: null, isAdmin: false, suspendedAt: '2026-12-16T10:00:00Z' },
  { id: 'mock-user-4', email: 'ling.reader@example.com', displayName: '夜讀者', createdAt: '2026-11-25T14:00:00Z', lastActiveAt: null, isAdmin: false, suspendedAt: null },
  ...Array.from({ length: 20 }, (_, index): AdminUser => ({
    id: `mock-user-extra-${index + 1}`,
    email: `investigator${index + 1}@example.com`,
    displayName: `調查員 ${index + 1}`,
    createdAt: new Date(Date.UTC(2026, 10, 20 - index, 6)).toISOString(),
    lastActiveAt: index % 3 === 0 ? null : new Date(Date.UTC(2026, 11, 15 - index, 6)).toISOString(),
    isAdmin: false,
    suspendedAt: null,
  })),
];

export const mockAdminRooms: AdminRoom[] = [
  { roomCode: 'K4P9Z2', scriptTitle: '幽靈莊園', gmDisplayName: '夜讀者', status: 'waiting', memberCount: 1, maxPlayers: 4, createdAt: '2026-10-02T12:00:00Z', lastActivityAt: '2026-10-20T12:00:00Z' },
  { roomCode: 'B7R2M5', scriptTitle: null, gmDisplayName: '已刪除的使用者', status: 'playing', memberCount: 3, maxPlayers: 5, createdAt: '2026-10-10T12:00:00Z', lastActivityAt: '2026-11-02T08:00:00Z' },
  { roomCode: 'A7F3K9', scriptTitle: '夜行的圖書館', gmDisplayName: '翎', status: 'waiting', memberCount: 2, maxPlayers: 4, createdAt: '2026-12-01T12:00:00Z', lastActivityAt: '2026-12-16T10:00:00Z' },
  { roomCode: 'Q2M8T4', scriptTitle: '雪夜列車', gmDisplayName: '測試玩家', status: 'playing', memberCount: 4, maxPlayers: 4, createdAt: '2026-12-08T12:00:00Z', lastActivityAt: '2026-12-18T02:00:00Z' },
];

export const mockAdminLogs: AdminLogEntry[] = [
  { id: '2', adminDisplayName: '翎', action: 'suspend_user', targetLabel: 'spam.bot@example.com', reason: '在多個房間洗版', createdAt: '2026-12-16T10:00:00Z' },
  { id: '1', adminDisplayName: '翎', action: 'hide_room', targetLabel: 'Z9X8C7', reason: '超過 30 天沒有活動', createdAt: '2026-12-12T09:00:00Z' },
];

import type { Character, Donation, Room, Script } from '@takoyaki/shared';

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

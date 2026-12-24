// 測試用：只實作場景功能用到的 Prisma 方法，資料放在記憶體裡，不連資料庫
const IDS = {
  room: '10000000-0000-4000-8000-000000000001',
  gm: '20000000-0000-4000-8000-000000000000',
  cheli: '20000000-0000-4000-8000-000000000001',
  strawberry: '20000000-0000-4000-8000-000000000002',
  bulu: '20000000-0000-4000-8000-000000000003',
  potato: '20000000-0000-4000-8000-000000000004',
  outsider: '20000000-0000-4000-8000-000000000009',
  library: '30000000-0000-4000-8000-000000000001',
  castle: '30000000-0000-4000-8000-000000000002',
  study: '30000000-0000-4000-8000-000000000003',
  librarian: '30000000-0000-4000-8000-000000000011',
  oldMan: '30000000-0000-4000-8000-000000000012',
  cat: '30000000-0000-4000-8000-000000000013',
  owl: '30000000-0000-4000-8000-000000000014',
};
export { IDS };

const sameKey = (where, row) => Object.entries(where).every(([key, value]) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return row[key] === value;
  return Array.isArray(value.in) ? value.in.includes(row[key]) : sameKey(value, row);
});

/** 照 orderBy 的欄位由小到大排 */
const sorted = (rows, orderBy) => [...rows].sort((a, b) => {
  for (const key of orderBy.flatMap(Object.keys)) {
    if (a[key] < b[key]) return -1;
    if (a[key] > b[key]) return 1;
  }
  return 0;
});

function table(rows = [], defaults = {}) {
  const find = (where) => rows.find((row) => sameKey(where, row)) ?? null;
  return {
    rows,
    findUnique: async ({ where }) => find(where),
    findFirst: async ({ where }) => find(where),
    findMany: async ({ where = {}, orderBy = [] } = {}) => sorted(rows.filter((row) => sameKey(where, row)), orderBy),
    create: async ({ data }) => { rows.push({ ...data }); return data; },
    update: async ({ where, data }) => Object.assign(find(where), data),
    upsert: async ({ where, create, update }) => {
      const row = find(where);
      if (row) return Object.assign(row, update);
      const created = { ...defaults, ...create };
      rows.push(created);
      return created;
    },
    deleteMany: async ({ where }) => {
      const kept = rows.filter((row) => !sameKey(where, row));
      rows.splice(0, rows.length, ...kept);
    },
  };
}

/** 四位玩家都在「夜晚的圖書館」（房間場景）的房間 */
export function fakeSceneDb() {
  const players = [IDS.cheli, IDS.strawberry, IDS.bulu, IDS.potato];
  const db = {
    room: {
      findFirst: async () => ({ id: IDS.room, roomCode: 'A7F3K9', gmId: IDS.gm, status: 'playing', settings: {} }),
      findUnique: async () => ({ gmId: IDS.gm, scriptId: 'no-script' }),
      update: async () => undefined,
    },
    script: { findFirst: async () => null },
    roomMember: table([IDS.gm, ...players].map((userId) => ({ roomId: IDS.room, userId }))),
    roomScene: table([{
      roomId: IDS.room, backgroundAssetId: IDS.library, caption: '夜晚的圖書館', shownPortraitIds: [], shownPropId: null,
    }]),
    roomMemberScene: table([], { caption: '' }),
    roomSceneOverlay: table([], { shownPortraitIds: [], shownPropId: null }),
    roomSceneAccess: table([], { isVisited: false }),
    roomAsset: table([
      { id: IDS.library, roomId: IDS.room, name: '夜晚的圖書館', category: 'background', deletedAt: null, uploaderId: IDS.gm },
      { id: IDS.castle, roomId: IDS.room, name: '山丘上的古堡', category: 'background', deletedAt: null, uploaderId: IDS.gm },
      { id: IDS.study, roomId: IDS.room, name: '舊書房', category: 'background', deletedAt: null, uploaderId: IDS.gm },
      ...[IDS.librarian, IDS.oldMan, IDS.cat, IDS.owl].map((id) =>
        ({ id, roomId: IDS.room, name: 'NPC', category: 'portrait', deletedAt: null, uploaderId: IDS.gm })),
    ]),
    $queryRaw: async () => [{ status: 'playing', settings: {} }],
  };
  db.$transaction = async (work) => work(db);
  return db;
}

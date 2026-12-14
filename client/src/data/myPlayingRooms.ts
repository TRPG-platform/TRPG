import type { RecruitingRoom, RecruitingSort } from './recruiting';

// 首頁近期開團的卡片資料與篩選、排序（home-page「Upcoming recruiting games」）。
// 只放純函式，不讀 import.meta.env，單元測試可以直接載入；讀取 API 的 getMyPlayingRooms 在 recruiting.ts。

/** 跑團中、我是 GM 或玩家的房間（GET /api/v1/rooms/mine 的回應格式）。 */
export interface MyPlayingRoom extends Omit<RecruitingRoom, 'tag'> {
  /** 我在這個房間的身分。 */
  role: 'gm' | 'pl';
}

/** 假資料用：卡片加上房間狀態，用來確認篩選規則。 */
export interface MyRoomWithStatus {
  room: MyPlayingRoom;
  status: 'waiting' | 'playing' | 'ended';
}

/**
 * 依規格篩選：跑團中的房間；不限筆數。（是不是我的房間由伺服器判斷，假資料本來就只放我的。）
 * 排序：created = 建立時間最新在前；scheduled = 開團時間最近在前，沒設時間的排最後。
 */
export function pickMyPlaying(rooms: MyRoomWithStatus[], sort: RecruitingSort): MyPlayingRoom[] {
  const scheduled = (room: MyPlayingRoom) =>
    room.scheduledAt === null ? Number.POSITIVE_INFINITY : Date.parse(room.scheduledAt);
  return rooms
    .filter((item) => item.status === 'playing')
    .map((item) => item.room)
    .sort((a, b) =>
      sort === 'created'
        ? Date.parse(b.createdAt) - Date.parse(a.createdAt)
        : scheduled(a) - scheduled(b) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
}

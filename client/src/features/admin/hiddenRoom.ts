import type { RoomStateSnapshot } from '../../data/roomState';

/** 已下架的房間（#256）要顯示的訊息：GM 看得到原因，其他人看不到；沒有下架時回傳 null。 */
export function hiddenRoomMessage(state: RoomStateSnapshot): string | null {
  if (!state.room.hiddenAt) return null;
  return state.currentUserId === state.room.gmId
    ? `這個房間已被管理員下架：${state.room.hiddenReason ?? ''}`
    : '這個房間已被管理員下架';
}

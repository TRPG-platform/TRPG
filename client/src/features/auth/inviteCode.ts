/** 登入後要去的頁面是邀請連結（/join/房號）時，回傳房號；不是就回傳 null。 */
export function inviteRoomCode(target: string): string | null {
  return /^\/join\/([a-z0-9]{6})\/?(?:[?#]|$)/i.exec(target)?.[1].toUpperCase() ?? null;
}

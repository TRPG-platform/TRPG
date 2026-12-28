// 未讀私訊（game-room-chat「Unread whisper tabs」）：記住還沒看的私訊，分頁邊框才知道要不要閃爍。
// 只存在這個畫面上，重新整理就會清掉；後端沒有已讀紀錄。

export interface UnreadWhisper {
  id: string;
  /** 傳私訊給我的人，也就是這則私訊所在的分頁 */
  peerId: string;
}

interface WhisperMessage {
  id: string;
  channel: string;
  senderId: string;
}

/** 收到新訊息：別人傳來的私訊、而且沒有正在看他的分頁，才算未讀。openPeerId 是正在看的私訊分頁，沒有就給空字串。 */
export function addUnread(
  unread: UnreadWhisper[],
  message: WhisperMessage,
  currentUserId: string,
  openPeerId: string,
): UnreadWhisper[] {
  const { id, channel, senderId } = message;
  if (channel !== 'whisper' || senderId === currentUserId || senderId === openPeerId) return unread;
  if (unread.some((item) => item.id === id)) return unread;
  return [...unread, { id, peerId: senderId }];
}

/** 點開或關閉某人的分頁：他傳來的都不再算未讀。 */
export function clearUnread(unread: UnreadWhisper[], peerId: string): UnreadWhisper[] {
  return unread.some((item) => item.peerId === peerId)
    ? unread.filter((item) => item.peerId !== peerId)
    : unread;
}

/** 對方在我看之前就刪除訊息：那一則不再算未讀。 */
export function removeUnread(unread: UnreadWhisper[], messageId: string): UnreadWhisper[] {
  return unread.some((item) => item.id === messageId)
    ? unread.filter((item) => item.id !== messageId)
    : unread;
}

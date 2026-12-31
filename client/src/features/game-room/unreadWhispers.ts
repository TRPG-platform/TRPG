// 未讀訊息（game-room-chat「Unread chat tabs」）：記住還沒看的訊息，分頁邊框才知道要不要閃爍。
// 主要、場外、線索和每個人的私訊分頁都適用。只存在這個畫面上，重新整理就會清掉；後端沒有已讀紀錄。

export interface UnreadMessage {
  id: string;
  /** 訊息所在的分頁：main、ooc、clue，私訊是 whisper:<對方的 id> */
  tab: string;
}

interface IncomingMessage {
  id: string;
  channel: string;
  senderId: string;
}

/** 收到新訊息：別人傳來的、而且沒有正在看那個分頁，才算未讀。openTab 是正在看的分頁，都沒在看（例如在劇本分頁）就給空字串。 */
export function addUnread(
  unread: UnreadMessage[],
  message: IncomingMessage,
  currentUserId: string,
  openTab: string,
): UnreadMessage[] {
  const { id, channel, senderId } = message;
  const tab = channel === 'whisper' ? `whisper:${senderId}` : channel;
  if (senderId === currentUserId || tab === openTab) return unread;
  if (unread.some((item) => item.id === id)) return unread;
  return [...unread, { id, tab }];
}

/** 點開或關閉某個分頁：裡面的訊息都不再算未讀。 */
export function clearUnread(unread: UnreadMessage[], tab: string): UnreadMessage[] {
  return unread.some((item) => item.tab === tab)
    ? unread.filter((item) => item.tab !== tab)
    : unread;
}

/** 對方在我看之前就刪除訊息：那一則不再算未讀。 */
export function removeUnread(unread: UnreadMessage[], messageId: string): UnreadMessage[] {
  return unread.some((item) => item.id === messageId)
    ? unread.filter((item) => item.id !== messageId)
    : unread;
}

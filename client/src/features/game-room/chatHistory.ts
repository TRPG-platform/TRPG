// 聊天紀錄分頁（game-room-chat「Message history」）：先讀最新 50 則，捲到頂再往前讀 50 則。
// 後端一次最多回 50 則，由舊到新；這裡負責把「最新一頁」和已經載入的舊訊息接起來。

/** 和後端 messages.ts 的 PAGE_SIZE 一致；回傳滿一頁代表前面可能還有。 */
export const CHAT_PAGE_SIZE = 50;

interface ChatItem {
  id: string;
  createdAt: string;
}

export interface ChatHistory<T extends ChatItem> {
  /** 由舊到新 */
  items: T[];
  /** 前面還有沒載入的訊息 */
  hasOlder: boolean;
}

/** 讀一頁訊息；before 是目前最舊那一則的 id */
type LoadPage<T> = (before?: string) => Promise<T[]>;

/** 排序和後端一樣：先比時間，時間相同再比 id。 */
function isOlder(a: ChatItem, b: ChatItem): boolean {
  const difference = Date.parse(a.createdAt) - Date.parse(b.createdAt);
  return difference < 0 || (difference === 0 && a.id < b.id);
}

/**
 * 重新讀取最新訊息。平常只讀一頁；但已經載入的訊息接不上（斷線期間超過一頁新訊息），
 * 或 isFull（重新連線，舊訊息可能被改過或刪掉）時，往前讀到原本載入的最舊那一則為止。
 */
export async function loadLatest<T extends ChatItem>(
  loadPage: LoadPage<T>,
  loaded: readonly T[],
  isFull: boolean,
): Promise<ChatHistory<T>> {
  let page = await loadPage();
  let items = page;
  const oldestLoaded = loaded[0];
  const loadedIds = new Set(loaded.map((item) => item.id));
  const isConnected = page.some((item) => loadedIds.has(item.id));
  if (oldestLoaded && (isFull || !isConnected)) {
    while (page.length === CHAT_PAGE_SIZE && isOlder(oldestLoaded, items[0])) {
      page = await loadPage(items[0].id);
      items = [...page, ...items];
    }
  }
  return { items, hasOlder: page.length === CHAT_PAGE_SIZE };
}

/** 用剛讀到的最新訊息更新畫面，保留更早之前載入的訊息。 */
export function mergeLatest<T extends ChatItem>(
  current: ChatHistory<T>,
  latest: ChatHistory<T>,
): ChatHistory<T> {
  // 沒有更早的訊息了，讀到的就是全部
  if (!latest.hasOlder) return latest;
  const older = current.items.filter((item) => isOlder(item, latest.items[0]));
  return older.length ? { items: [...older, ...latest.items], hasOlder: current.hasOlder } : latest;
}

/** 把往前讀到的一頁接在最上面。 */
export function prependOlder<T extends ChatItem>(current: ChatHistory<T>, page: readonly T[]): ChatHistory<T> {
  const first = current.items[0];
  const older = first ? page.filter((item) => isOlder(item, first)) : [...page];
  return { items: [...older, ...current.items], hasOlder: page.length === CHAT_PAGE_SIZE };
}

/**
 * 收到新訊息（推送或自己剛送出），直接放進紀錄（#259），不用重新讀取整頁。
 * 已經有同一則就用新的取代；按時間插到正確位置，比畫面上最舊的還舊就不放（那是還沒載入的範圍）。
 */
export function insertMessage<T extends ChatItem>(current: ChatHistory<T>, message: T): ChatHistory<T> {
  if (current.items.some((item) => item.id === message.id)) {
    return { ...current, items: current.items.map((item) => (item.id === message.id ? message : item)) };
  }
  const first = current.items[0];
  if (first && current.hasOlder && isOlder(message, first)) return current;
  const index = current.items.findIndex((item) => isOlder(message, item));
  const items = index < 0 ? [...current.items, message] : [...current.items.slice(0, index), message, ...current.items.slice(index)];
  return { ...current, items };
}

/** 已經載入的訊息被編輯或刪除；不在畫面上的訊息不用處理。 */
export function applyChange<T extends ChatItem>(
  current: ChatHistory<T>,
  type: string | undefined,
  message: Partial<T> | undefined,
): ChatHistory<T> {
  if (!message?.id || !current.items.some((item) => item.id === message.id)) return current;
  if (type === 'message.deleted') {
    return { ...current, items: current.items.filter((item) => item.id !== message.id) };
  }
  if (type === 'message.updated') {
    return { ...current, items: current.items.map((item) => (item.id === message.id ? { ...item, ...message } : item)) };
  }
  return current;
}

export const LOADING_MESSAGE_INTERVAL_MS = 3000;

export const loadingMessages = [
  '正在預熱章魚燒烤盤',
  '正在進行章魚燒熟度判定',
  '正在倒入麵糊',
  '正在擲出美味檢定',
  '正在放入章魚塊',
  '正在確認章魚燒沒有大失敗',
  '正在翻滾章魚燒',
  '正在進行章魚的 SAN 值檢定',
  '正在刷上特製醬汁',
  '正在召喚柴魚片',
  '正在擠美乃滋',
  '正在加入不可名狀的配料',
  '正在撒上海苔粉',
  '正在說服章魚進入烤盤',
  '正在準備柴魚片',
  '正在確認 GM 的料理技能',
  '正在偷偷多放一塊章魚',
  '正在裝入冒險的紙盒',
  '章魚燒即將出爐',
  '正在為冒險增添風味',
] as const;

export function loadingMessageIndex(elapsedMs: number) {
  return Math.floor(Math.max(0, elapsedMs) / LOADING_MESSAGE_INTERVAL_MS) % loadingMessages.length;
}

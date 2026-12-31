/**
 * 近期開團卡片的開團時間，例如「12/31 20:05」；不是今年的加上年份「2025/12/31 20:05」。
 * 用房間建立的時間（系統自動記錄，GM 不用填），以瀏覽器的時區顯示。
 */
export function formatOpenedAt(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  const year = date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()}/`;
  return `${year}${date.getMonth() + 1}/${date.getDate()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

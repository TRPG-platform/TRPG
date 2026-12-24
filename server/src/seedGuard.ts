// 測試資料（prisma/seed.ts）只能寫進自己電腦的資料庫。
// 裡面的帳號密碼是公開的，還有一個管理員，寫進正式站的話任何人都能登入後台。

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** 不能寫入測試資料時回傳原因；可以寫入回 null。 */
export function seedBlockedReason(
  databaseUrl: string | undefined,
  nodeEnv: string | undefined,
): string | null {
  if (nodeEnv === 'production') return '正式環境不能建立測試帳號';
  if (!databaseUrl || !URL.canParse(databaseUrl)) return '沒有設定 DATABASE_URL，或格式不正確';
  if (!LOCAL_HOSTS.includes(new URL(databaseUrl).hostname)) {
    return '測試帳號只能建立在自己電腦的資料庫（localhost）';
  }
  return null;
}

// 登入相關 cookie 的 secure 設定（這個檔不連資料庫，測試可以直接 import）。

/**
 * 正式環境的 cookie 只走 https；本機開發是 http，不能加 secure，不然瀏覽器不會存。
 * 每次設 cookie 時才讀 NODE_ENV，不在載入時就固定。
 */
export const cookieSecurity = (): { secure?: true } =>
  process.env.NODE_ENV === 'production' ? { secure: true } : {};

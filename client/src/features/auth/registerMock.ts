// 註冊的假資料（#61）。後端註冊票（account-auth 任務 2.1）完成後，
// 改成呼叫 api/ 資料層的 POST /api/auth/register，這個檔案就可以刪掉。

/** 假裝已經有人用的 Email；用來測「此 Email 已被使用」。 */
const TAKEN_EMAILS = ['ling@takoyaki.tw'];

/** Email 不分大小寫，所以 LING@takoyaki.tw 也算已被使用。 */
export function isEmailTaken(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return TAKEN_EMAILS.includes(normalized);
}

// 註冊的假資料（#61）。後端註冊票（account-auth 任務 2.1）完成後，
// 改成呼叫 api/ 資料層的 POST /api/auth/register，這個檔案就可以刪掉。

/** 假裝已經有人用的帳號；用來測「此帳號已被使用」。 */
const TAKEN_ACCOUNTS = ['ling_01'];

/** 帳號不分大小寫，所以 LING_01 也算已被使用。 */
export function isAccountTaken(account: string): boolean {
  const normalized = account.toLowerCase();
  return TAKEN_ACCOUNTS.includes(normalized);
}

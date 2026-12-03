// 註冊和登入共用的假資料（#61、#74）。後端註冊票（account-auth 任務 2.1）完成後，
// 改成呼叫 api/ 資料層的 POST /api/auth/register，這個檔案就可以刪掉。

/** 假裝已經註冊的 Email；用來測註冊的「此 Email 已被使用」，也可以直接拿來登入。 */
const TAKEN_EMAILS = [
  'player@takoyaki.tw',
  // 給五位組員的測試帳號（#103），見 docs/testing/test-account.md
  'player1@takoyaki.tw',
  'player2@takoyaki.tw',
  'player3@takoyaki.tw',
  'player4@takoyaki.tw',
  'player5@takoyaki.tw',
];

const STORAGE_KEY = 'takoyaki.fakeRegisteredEmails';
let registeredEmails: string[] = [];

/** Email 不分大小寫，所以 PLAYER@takoyaki.tw 也算已被使用。 */
export function isEmailTaken(email: string): boolean {
  const normalized = normalizeEmail(email);
  return TAKEN_EMAILS.includes(normalized) || readRegisteredEmails().includes(normalized);
}

/** 假註冊成功後記下 Email，之後才能用它登入。只記 Email，不記密碼。 */
export function rememberRegisteredEmail(email: string): void {
  if (isEmailTaken(email)) return;
  registeredEmails = [...readRegisteredEmails(), normalizeEmail(email)];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(registeredEmails));
  } catch {
    // localStorage 不能用時只在這次分頁內生效
  }
}

/**
 * 假的驗證碼：不會真的寄信，所以固定一組並直接顯示在畫面上，才測得下去。
 * TODO(後端註冊票)：改成伺服器產生、寄到信箱、由伺服器比對，前端不能知道正確答案。
 */
export const MOCK_VERIFICATION_CODE = '123456';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function readRegisteredEmails(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (Array.isArray(stored)) return stored.filter((item) => typeof item === 'string');
  } catch {
    // 讀不到或內容壞掉時，用這次分頁記住的
  }
  return registeredEmails;
}

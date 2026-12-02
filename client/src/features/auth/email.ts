// 登入、註冊、忘記密碼三個表單共用的 Email 檢查，規則才不會各寫各的。

const MIN_NAME_LENGTH = 4;
const MAX_NAME_LENGTH = 20;

const EMPTY_ERROR = '請輸入 Email';
const FORMAT_ERROR = 'Email 格式不正確';
const NAME_LENGTH_ERROR = `Email 的 @ 前面需為 ${MIN_NAME_LENGTH}–${MAX_NAME_LENGTH} 個英數字或符號`;

// @ 前面：英文、數字、特殊符號（點不能在頭尾，也不能連續）
// @ 後面：至少一個點的網域，例如 gmail.com、mail.edu.tw；最後一段至少兩個英文字母
// 只檢查格式，真的收不收得到信要等寄驗證信才知道。
const EMAIL_PATTERN =
  /^[\w!#$%&'*+/=?^`{|}~-]+(?:\.[\w!#$%&'*+/=?^`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

/** 回傳要顯示的錯誤文字；格式正確就回傳 undefined。 */
export function getEmailError(value: string): string | undefined {
  const email = value.trim();
  if (email === '') return EMPTY_ERROR;
  if (!EMAIL_PATTERN.test(email)) return FORMAT_ERROR;

  const nameLength = email.indexOf('@');
  if (nameLength < MIN_NAME_LENGTH || nameLength > MAX_NAME_LENGTH) return NAME_LENGTH_ERROR;

  return undefined;
}

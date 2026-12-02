// 登入、註冊共用的密碼檢查。

const MIN_LENGTH = 6;
const EMPTY_ERROR = '請輸入密碼';
const FORMAT_ERROR = `密碼至少 ${MIN_LENGTH} 個字，要有英文和數字`;

/** 回傳要顯示的錯誤文字；符合規則就回傳 undefined。特殊符號可以用，但不強制。 */
export function getPasswordError(password: string): string | undefined {
  if (password === '') return EMPTY_ERROR;

  const isLongEnough = password.length >= MIN_LENGTH;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  if (!isLongEnough || !hasLetter || !hasDigit) return FORMAT_ERROR;

  return undefined;
}

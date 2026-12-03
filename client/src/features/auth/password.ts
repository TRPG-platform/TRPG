// 登入、註冊共用的密碼檢查。

const MIN_LENGTH = 6;
const EMPTY_ERROR = '請輸入密碼';
/** 密碼規則的說明：註冊欄位的提示和格式不符的紅字共用同一句。 */
export const PASSWORD_RULE_TEXT = `密碼長度需至少 ${MIN_LENGTH} 個字元，需含數字、英文組合`;

/** 回傳要顯示的錯誤文字；符合規則就回傳 undefined。特殊符號可以用，但不強制。 */
export function getPasswordError(password: string): string | undefined {
  if (password === '') return EMPTY_ERROR;

  const isLongEnough = password.length >= MIN_LENGTH;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  if (!isLongEnough || !hasLetter || !hasDigit) return PASSWORD_RULE_TEXT;

  return undefined;
}

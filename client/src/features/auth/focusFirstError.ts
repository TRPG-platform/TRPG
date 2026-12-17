/**
 * 送出表單有錯時，把游標移到「畫面上最上面那個有錯的欄位」。
 * fieldIds 的順序要跟畫面上欄位的順序一樣（物件的 key 會照寫的順序排）。
 * 登入、註冊共用。
 */
export function focusFirstError<Field extends string>(
  fieldIds: Record<Field, string>,
  errors: Partial<Record<Field, string>>,
) {
  const firstField = (Object.keys(fieldIds) as Field[]).find((field) => errors[field]);
  if (firstField) document.getElementById(fieldIds[firstField])?.focus();
}

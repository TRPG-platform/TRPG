import { dataSource } from './index';

/** 後端錯誤：code 用來分「連結失效」和一般錯誤，fields 是各欄位的紅字。 */
export class PasswordResetError extends Error {
  readonly code: string;
  readonly fields: Record<string, string>;

  constructor(message: string, code = '', fields: Record<string, string> = {}) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
}

async function sendJson(method: 'POST' | 'PUT', path: string, body: unknown): Promise<void> {
  const response = await fetch(path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.ok) return;

  const data = (await response.json().catch(() => null)) as {
    error?: { code?: string; message?: string; fields?: Record<string, string> };
  } | null;
  throw new PasswordResetError(
    data?.error?.message ?? '操作失敗，請稍後再試。',
    data?.error?.code,
    data?.error?.fields,
  );
}

/**
 * 忘記密碼：請後端寄重設連結（POST /api/v1/auth/password-resets）。
 * 不管 Email 有沒有註冊，後端都回 202，畫面也一律顯示同一段說明。
 */
export async function requestPasswordReset(email: string): Promise<void> {
  if (dataSource === 'mock') return;
  await sendJson('POST', '/api/v1/auth/password-resets', { email });
}

/**
 * 用重設連結裡的 token 設新密碼（PUT /api/v1/auth/password）。
 * 成功後後端會把這個帳號的所有裝置登出，要重新登入。
 */
export async function resetPassword(input: {
  resetToken: string;
  password: string;
  passwordConfirm: string;
}): Promise<void> {
  if (dataSource === 'mock') return;
  await sendJson('PUT', '/api/v1/auth/password', input);
}

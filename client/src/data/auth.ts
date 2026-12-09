/** 使用後端登入並由瀏覽器保存 HttpOnly session cookie。 */
export async function login(email: string, password: string): Promise<void> {
  const response = await fetch('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? '登入失敗，請稍後再試。');
  }
}

export async function logout(): Promise<void> {
  const response = await fetch('/api/v1/auth/logout', { method: 'POST' });
  if (!response.ok) throw new Error('登出失敗，請稍後再試。');
}

export async function hasSession(): Promise<boolean> {
  const response = await fetch('/api/v1/auth/me');
  if (response.status === 401) return false;
  if (!response.ok) throw new Error('無法確認登入狀態。');
  return true;
}

async function postAuth(path: string, body: unknown): Promise<void> {
  const response = await fetch(`/api/v1/auth/${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { error?: { message?: string; fields?: Record<string, string> } } | null;
    const fieldMessage = data?.error?.fields ? Object.values(data.error.fields).join('；') : '';
    throw new Error(fieldMessage || data?.error?.message || '操作失敗，請稍後再試。');
  }
}

export function requestVerificationCode(email: string) {
  return postAuth('verification-codes', { email });
}

export function registerAccount(input: { email: string; displayName: string; password: string; passwordConfirm: string; verificationCode: string }) {
  return postAuth('register', input);
}

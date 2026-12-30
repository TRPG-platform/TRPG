// 登入後要回去的頁面（app-shell「Login redirect for protected pages」）。
// 用 Email 登入時寫在登入頁網址的 ?redirect=。用 Google、Discord 登入會離開網站再回到首頁，
// 網址上的 ?redirect= 會不見，所以離開前先存在這個分頁（sessionStorage），回來時再帶過去。

const STORAGE_KEY = 'takoyaki.returnPath';

/** 只接受站內路徑，避免被拿來導到外部網站。 */
function isSitePath(path: string | null): path is string {
  return path !== null && path.startsWith('/') && !path.startsWith('//');
}

/** 去 Google、Discord 登入前，記住登入後要回去的頁面；本來就要回首頁時不用記。 */
export function rememberReturnPath(path: string): void {
  try {
    if (path === '/') sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, path);
  } catch {
    // sessionStorage 不能用時，登入後照舊回首頁
  }
}

export function readReturnPath(): string | null {
  try {
    const path = sessionStorage.getItem(STORAGE_KEY);
    return isSitePath(path) ? path : null;
  } catch {
    return null;
  }
}

export function clearReturnPath(): void {
  rememberReturnPath('/');
}

/** 從登入頁網址找出登入後要去的頁面，沒有或不合法時是首頁。 */
export function returnPathFrom(search: string): string {
  const params = new URLSearchParams(search);
  const target = params.get('redirect');
  if (isSitePath(target)) return target;
  // Google、Discord 登入失敗時會回到 /login?google=… 或 ?discord=…，沒有 ?redirect=
  const isBackFromSocial = params.has('google') || params.has('discord');
  return (isBackFromSocial ? readReturnPath() : null) ?? '/';
}

const BASE = '/api/v1/scripts/transfer';
export const SCRIPT_PACKAGE_LIMIT = 100 * 1024 * 1024;

async function request(path: string, init?: RequestInit) {
  const response = await fetch(BASE + path, init);
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new Error(problem?.error?.message ?? `劇本操作失敗（HTTP ${response.status}）。`);
  }
  return response;
}
const jsonPost = (ids: string[]) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) });

export async function exportSelectedScripts(ids: string[]) {
  const response = await request('/export', jsonPost(ids));
  const file = await response.blob();
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = `takoyaki-scripts-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importScriptFile(file: File): Promise<{ count: number; ids: string[] }> {
  if (!file.name.toLowerCase().endsWith('.json') || file.size === 0 || file.size > SCRIPT_PACKAGE_LIMIT) throw new Error('請選擇 100 MB 以下的劇本 JSON 檔。');
  const response = await request('/import', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file });
  return response.json();
}

export async function createScriptShare(ids: string[]): Promise<{ token: string; titles: string[] }> {
  return (await request('/shares', jsonPost(ids))).json();
}
export async function revokeScriptShare(token: string) {
  await request(`/shares/${encodeURIComponent(token)}`, { method: 'DELETE' });
}
export async function readScriptShare(token: string, signal?: AbortSignal): Promise<{ titles: string[] }> {
  return (await request(`/preview/${encodeURIComponent(token)}`, { signal })).json();
}
export async function importScriptShare(token: string): Promise<{ count: number; ids: string[] }> {
  return (await request(`/shares/${encodeURIComponent(token)}/import`, { method: 'POST' })).json();
}

export function parseScriptShareLink(value: string, origin: string): string {
  const message = '請貼上本站分享出的完整劇本連結。';
  let link: URL;
  try { link = new URL(value.trim()); } catch { throw new Error(message); }
  const current = new URL(origin);
  const local = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host);
  const sameSite = link.origin === current.origin ||
    (local(link.hostname) && local(current.hostname) && link.protocol === current.protocol && link.port === current.port);
  const match = /^\/scripts\/shared\/([a-f0-9]{64})\/?$/.exec(link.pathname);
  if (!['http:', 'https:'].includes(link.protocol) || !sameSite || link.username || link.password || link.search || link.hash || !match) throw new Error(message);
  return match[1];
}

// 同一次登入接續導入共用 Promise，避免 StrictMode 或重新掛載重複新增。
const loginImports = new Map<string, Promise<{ count: number; ids: string[] }>>();
export function importScriptShareAfterLogin(token: string) {
  const existing = loginImports.get(token);
  if (existing) return existing;
  const operation = importScriptShare(token).finally(() => { loginImports.delete(token); });
  loginImports.set(token, operation);
  return operation;
}

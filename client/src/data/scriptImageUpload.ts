export async function uploadScriptImage(file: File, kind: 'cover' | 'entry'): Promise<string> {
  const types = kind === 'cover' ? ['image/jpeg', 'image/png'] : ['image/jpeg', 'image/png', 'image/webp'];
  const megabytes = kind === 'cover' ? 5 : 2;
  if (!types.includes(file.type) || file.size <= 0 || file.size > megabytes * 1024 * 1024) {
    throw new Error(`請選擇 ${megabytes} MB 以下的${kind === 'cover' ? ' JPG 或 PNG' : ' JPG、PNG 或 WebP'} 圖片。`);
  }
  const response = await fetch(`/api/v1/scripts/images/${kind}`, {
    method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file,
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new Error(problem?.error?.message ?? `圖片上傳失敗（HTTP ${response.status}）`);
  }
  const result: unknown = await response.json();
  if (!result || typeof result !== 'object' || !('url' in result) || typeof result.url !== 'string') {
    throw new Error('圖片服務回傳格式不正確。');
  }
  return result.url;
}

/** Validate the merged document, not only the keys in a PATCH request. */
export function validateScriptFields(value: Record<string, unknown>, requireComplete = true): void {
  const missing: string[] = [];
  if (typeof value.title !== 'string' || !value.title.trim()) missing.push('劇本標題');
  if (typeof value.synopsis !== 'string' || !value.synopsis.trim()) missing.push('劇本簡介');
  if (typeof value.coverUrl !== 'string' || !value.coverUrl.trim()) missing.push('封面圖片');
  const document = value.content;
  const scenes = document && typeof document === 'object' && 'scenes' in document && Array.isArray(document.scenes)
    ? document.scenes.filter(scene => scene && typeof scene === 'object' && !scene.parentId) : [];
  if (!scenes.some(scene => typeof scene.imageUrl === 'string' && scene.imageUrl.trim())) missing.push('至少一個有圖片的場景');
  if (requireComplete && missing.length) throw new Error('請補齊必填項目：' + missing.join('、') + '。');
  const title = value.title;
  if (typeof title !== 'string' || (requireComplete && !title.trim()) || title.length > 20) throw new Error('劇本標題須為 1–20 字。');
  if (typeof value.synopsis !== 'string' || value.synopsis.length > 500) throw new Error('劇本簡介最多 500 字。');
  if (value.ruleSystem !== 'CoC 7e') throw new Error('目前僅支援 CoC 7e；CoC 6e 與 CoC 5e 尚未開放。');
  // Empty category is retained for earlier API-created drafts.
  if (!['', '調查劇本', '冒險劇本', '其他'].includes(String(value.category))) throw new Error('劇本類型不正確。');
  if (!Array.isArray(value.tags) || value.tags.length > 5 || value.tags.some(tag =>
    typeof tag !== 'string' || !tag.trim() || tag.length > 8)) throw new Error('最多 5 個標籤，每個須為 1–8 字。');
  for (const [min, max, limit, label] of [
    ['playerMin', 'playerMax', 10, '遊玩人數'], ['estimatedHoursMin', 'estimatedHoursMax', 24, '預估時數'],
  ] as const) {
    const first = value[min]; const last = value[max];
    if (first === null && last === null) continue;
    if (typeof first !== 'number' || typeof last !== 'number' || !Number.isInteger(first) ||
      !Number.isInteger(last) || first < 1 || last > limit || first > last) {
      throw new Error(`${label}的最小值與最大值須一起填寫，介於 1–${limit}，最小值不得大於最大值。`);
    }
  }
  const image = (url: unknown) => {
    if (url === undefined || url === null || url === '') return;
    if (typeof url !== 'string') throw new Error('圖片網址格式不正確。');
    if (/^\/api\/(?:(?:v1\/)?script-images|v1\/scripts\/images)\/[0-9a-f-]{36}\.(png|jpg|webp)$/.test(url)) return;
    try {
      const parsed = new URL(url);
      if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error();
    } catch { throw new Error('圖片須使用已上傳的圖片網址或 HTTP(S) 網址。'); }
  };
  image(value.coverUrl);
  const content = value.content;
  if (content && typeof content === 'object' && 'scenes' in content && Array.isArray(content.scenes)) {
    if (content.scenes.filter(scene => !scene.parentId).length > 50) throw new Error('場景最多 50 個，不包含調查處。');
    for (const scene of content.scenes) image(scene.imageUrl);
    if ('npcs' in content && Array.isArray(content.npcs)) for (const npc of content.npcs) image(npc.imageUrl);
  }
}

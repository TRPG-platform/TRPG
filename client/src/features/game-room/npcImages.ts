import { useEffect, useState } from 'react';
import { speakerImageUrl } from '../../data/roomMessages';

// NPC 圖片只下載一次：聊天頭像和場景立繪共用，兩位 NPC 輪流發言時也不用重新下載。
// 只存在這個分頁的記憶體，離開遊戲房就清掉。

/** 讀取失敗（斷線、伺服器忙碌）時，隔多久再試一次 */
const RETRY_DELAYS_MS = [1000, 3000, 6000];

export interface NpcImageSource { code: string; npcId: string; /** 這位 NPC 說過的任何一則訊息；圖片只能透過訊息讀取 */ messageId: string }

const images = new Map<string, Promise<string | null>>();

const wait = (milliseconds: number) => new Promise<void>((resolve) => { setTimeout(resolve, milliseconds); });

/** 回傳可以放進 <img> 的網址；沒有圖片，或重試後仍讀不到時是 null */
async function download(url: string, delays: readonly number[]): Promise<string | null> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      // 外部網站的圖片會轉址，不一定允許程式讀取內容，交給 <img> 自己開
      const response = await fetch(url, { redirect: 'manual' });
      if (response.type === 'opaqueredirect') return url;
      if (response.ok) return URL.createObjectURL(await response.blob());
      if (response.status < 500) return null;
    } catch { /* 斷線：下面再試一次 */ }
    if (attempt >= delays.length) return null;
    await wait(delays[attempt]);
  }
}

export function loadNpcImage({ code, npcId, messageId }: NpcImageSource, delays: readonly number[] = RETRY_DELAYS_MS) {
  const key = `${code}:${npcId}`;
  const saved = images.get(key);
  if (saved) return saved;
  const loading = download(speakerImageUrl(code, messageId), delays);
  images.set(key, loading);
  // 讀不到的不記，下一次發言再試（例如 GM 之後才補上圖片）
  void loading.then((url) => { if (url === null && images.get(key) === loading) images.delete(key); });
  return loading;
}

/** 離開遊戲房時釋放記憶體 */
export function clearNpcImages() {
  for (const loading of images.values()) {
    void loading.then((url) => { if (url?.startsWith('blob:')) URL.revokeObjectURL(url); });
  }
  images.clear();
}

/** undefined = 讀取中（或沒有指定 NPC），null = 沒有圖片 */
export function useNpcImage(source: NpcImageSource | undefined): string | null | undefined {
  const { code, npcId, messageId } = source ?? {};
  const [loaded, setLoaded] = useState<{ npcId: string; url: string | null }>();
  useEffect(() => {
    if (!code || !npcId || !messageId) return;
    let isCurrent = true;
    void loadNpcImage({ code, npcId, messageId }).then((url) => { if (isCurrent) setLoaded({ npcId, url }); });
    return () => { isCurrent = false; };
  }, [code, npcId, messageId]);
  return loaded && loaded.npcId === npcId ? loaded.url : undefined;
}

import { useState } from 'react';

/** 聊天列表的發言者頭像。沒有圖片，或圖片讀不到時（例如 NPC 沒設定圖片）顯示空白圓圈 */
export default function ChatAvatar({ url, position }: { url: string | undefined; /** CSS object-position */ position?: string }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  if (!url || url === failedUrl) return <span className="game-room__avatar" aria-hidden="true" />;
  return <img className="game-room__avatar" src={url} alt="" style={{ objectPosition: position }} onError={() => setFailedUrl(url)} />;
}

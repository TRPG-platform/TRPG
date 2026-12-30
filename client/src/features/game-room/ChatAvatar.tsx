import { useState } from 'react';
import { useNpcImage, type NpcImageSource } from './npcImages';

interface ChatAvatarProps {
  /** 玩家的頭像網址 */
  url?: string;
  /** NPC 發言時改讀這位 NPC 的圖片 */
  npc?: NpcImageSource;
  /** CSS object-position */
  position?: string;
}

/** 聊天列表的發言者頭像。沒有圖片，或圖片讀不到時（例如 NPC 沒設定圖片）顯示空白圓圈 */
export default function ChatAvatar({ url, npc, position }: ChatAvatarProps) {
  const npcUrl = useNpcImage(npc);
  const [failedUrl, setFailedUrl] = useState<string>();
  const source = npc ? npcUrl : url;
  if (!source || source === failedUrl) return <span className="game-room__avatar" aria-hidden="true" />;
  return <img className="game-room__avatar" src={source} alt="" style={{ objectPosition: position }} onError={() => setFailedUrl(source)} />;
}

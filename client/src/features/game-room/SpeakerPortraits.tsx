import { useEffect, useState } from 'react';
import { speakerImageUrl } from '../../data/roomMessages';
import { DELETED_USER_NAME, type RoomStateMember } from '../../data/roomState';
import { loadTrimmedImage } from '../characters/portraitBounds';
import { inDisplayOrder, type Speaker } from './speakers';
import './SpeakerPortraits.css';

interface SpeakerPortraitsProps {
  roomCode: string;
  speakers: readonly Speaker[];
  members: readonly Pick<RoomStateMember, 'userId' | 'characterName' | 'displayName' | 'characterPortraitUrl'>[];
}

/** 場景圖下方的發言者立繪：NPC 在左、玩家在右。只是疊在圖上，不擋操作 */
export default function SpeakerPortraits({ roomCode, speakers, members }: SpeakerPortraitsProps) {
  if (speakers.length === 0) return null;
  return (
    <div className="speaker-portraits">
      {inDisplayOrder(speakers).map((speaker) => {
        const member = members.find((item) => item.userId === speaker.userId);
        const name = speaker.npcName ?? member?.characterName ?? member?.displayName ?? DELETED_USER_NAME;
        const url = speaker.npcName === null
          ? member?.characterPortraitUrl ?? null
          : speakerImageUrl(roomCode, speaker.messageId);
        return <Portrait key={speaker.key} side={speaker.side} name={name} url={url} />;
      })}
    </div>
  );
}

function Portrait({ side, name, url }: { side: Speaker['side']; name: string; url: string | null }) {
  /** undefined = 讀取中，null = 沒有圖片 */
  const [image, setImage] = useState<string | null>();
  useEffect(() => {
    let isCurrent = true;
    if (!url) { setImage(null); return; }
    // 切不了透明空白時（例如外部網站不允許讀取像素）直接顯示原圖
    loadTrimmedImage(url).then(
      (trimmed) => { if (isCurrent) setImage(trimmed); },
      () => { if (isCurrent) setImage(url); },
    );
    return () => { isCurrent = false; };
  }, [url]);

  if (image === undefined) return null;
  if (image) {
    return <img className="speaker-portraits__image" data-side={side} src={image} alt={name} onError={() => setImage(null)} />;
  }
  return (
    <figure className="speaker-portraits__silhouette" data-side={side}>
      <svg viewBox="0 0 80 100" aria-hidden="true">
        <circle cx="40" cy="30" r="20" />
        <path d="M4 100c0-30 14-44 36-44s36 14 36 44z" />
      </svg>
      <figcaption>{name}</figcaption>
    </figure>
  );
}

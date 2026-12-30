import { useEffect, useState } from 'react';
import { speakerDisplayName, type RoomStateMember, type RoomStateSnapshot } from '../../data/roomState';
import { loadTrimmedImage } from '../characters/portraitBounds';
import { useNpcImage, type NpcImageSource } from './npcImages';
import { inDisplayOrder, type Speaker } from './speakers';
import './SpeakerPortraits.css';

interface SpeakerPortraitsProps {
  roomCode: string;
  speakers: readonly Speaker[];
  members: readonly Pick<RoomStateMember, 'userId' | 'characterName' | 'displayName' | 'characterPortraitUrl'>[];
  /** 中途退出的玩家：立繪還留在場景上時，名字用他們的暱稱。 */
  departedMembers: RoomStateSnapshot['departedMembers'];
}

/** 場景圖下方的發言者立繪：NPC 在左、玩家在右。只是疊在圖上，不擋操作 */
export default function SpeakerPortraits({ roomCode, speakers, members, departedMembers }: SpeakerPortraitsProps) {
  if (speakers.length === 0) return null;
  return (
    <div className="speaker-portraits">
      {inDisplayOrder(speakers).map((speaker) => {
        const member = members.find((item) => item.userId === speaker.userId);
        const name = speaker.npcName ?? speakerDisplayName({ members, departedMembers }, speaker.userId);
        return speaker.npcId
          ? <NpcPortrait key={speaker.key} code={roomCode} npcId={speaker.npcId} messageId={speaker.messageId} name={name} />
          : <Portrait key={speaker.key} side="right" name={name} url={member?.characterPortraitUrl ?? null} />;
      })}
    </div>
  );
}

/** NPC 的圖片和聊天頭像共用同一份，不重複下載 */
function NpcPortrait({ name, ...source }: NpcImageSource & { name: string }) {
  const url = useNpcImage(source);
  return url === undefined ? null : <Portrait side="left" name={name} url={url} />;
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
  // 有圖片也在下面顯示名字（room-chat「Names under portraits」）
  if (image) {
    return (
      <figure className="speaker-portraits__figure" data-side={side}>
        <img className="speaker-portraits__image" src={image} alt="" onError={() => setImage(null)} />
        <figcaption>{name}</figcaption>
      </figure>
    );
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

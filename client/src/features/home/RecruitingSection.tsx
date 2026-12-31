import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { getMyRooms, type MyRoom } from '../../data/recruiting';
import { formatOpenedAt } from './openedAt';

// 近期開團（home-page「Upcoming recruiting games」）：等待中或跑團中、我是 GM 或玩家的房間，不限張數，橫向捲動。
// 關掉頁面或離開遊戲房後從這裡回去；最新建立的在前，篩選與排序由伺服器端做，這裡照回傳順序顯示。

// 點卡片直接回大廳或遊戲房（我已經是成員，不用再走加入流程）。
const roomHref = (room: MyRoom) =>
  `/rooms/${encodeURIComponent(room.roomCode)}${room.status === 'playing' ? '/game' : ''}`;

const ROLE_LABELS: Record<MyRoom['role'], string> = { gm: 'GM', pl: 'PL' };

function RecruitingCard({ room }: { room: MyRoom }) {
  const ruleFamily = room.ruleLabel.split(' ')[0];
  const players =
    room.playerMin === null || room.playerMax === null
      ? `上限 ${room.maxPlayers} 人`
      : room.playerMin === room.playerMax
        ? `${room.playerMax} 人`
        : `${room.playerMin}–${room.playerMax} 人`;
  const openedAt = formatOpenedAt(room.createdAt);

  return (
    <Link
      className="recruiting-card"
      to={roomHref(room)}
      aria-label={`回到 ${room.title}（${ROLE_LABELS[room.role]}），開團時間 ${openedAt}`}
    >
      <span className="recruiting-card__cover" aria-hidden="true">
        {room.coverUrl && <img src={room.coverUrl} alt="" />}
      </span>
      <span className="recruiting-card__rule">{room.ruleLabel}</span>
      <span className="recruiting-card__body">
        <span className="recruiting-card__title">{room.title}</span>
        <span className="recruiting-card__meta">
          {ruleFamily}｜{room.playStyle}｜{players}
        </span>
        <span className="recruiting-card__footer">
          <span className="recruiting-card__info">
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="currentColor">
              <circle cx="8" cy="5" r="2.2" />
              <circle cx="3.5" cy="6.5" r="1.7" />
              <circle cx="12.5" cy="6.5" r="1.7" />
              <path d="M4 14c0-2.6 1.8-4.6 4-4.6s4 2 4 4.6zM.5 13.5c0-2 1.3-3.5 3-3.5.4 0 .8.1 1.1.3-.8.9-1.3 2-1.4 3.2zM15.5 13.5c0-2-1.3-3.5-3-3.5-.4 0-.8.1-1.1.3.8.9 1.3 2 1.4 3.2z" />
            </svg>
            {room.status === 'playing' ? '跑團中' : '等待中'}（{room.joinedCount}/{room.maxPlayers}）
          </span>
          <span className="recruiting-card__info">
            <svg
              viewBox="0 0 16 16"
              width="12"
              height="12"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <circle cx="8" cy="8" r="6.2" />
              <path d="M8 4.6V8l2.3 1.5" />
            </svg>
            <time dateTime={room.createdAt}>開團 {openedAt}</time>
          </span>
          <span className="recruiting-card__tag">{ROLE_LABELS[room.role]}</span>
        </span>
      </span>
    </Link>
  );
}

export default function RecruitingSection() {
  const [rooms, setRooms] = useState<MyRoom[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getMyRooms('created', controller.signal)
      .then((list) => {
        setError('');
        setRooms(list);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : '讀取近期開團失敗');
      });
    return () => controller.abort();
  }, []);

  return (
    <section className="recruiting" aria-labelledby="recruiting-title">
      <div className="recruiting__header">
        <h2 id="recruiting-title" className="recruiting__title">
          近期開團
        </h2>
      </div>
      {error ? (
        <p className="recruiting__message">{error}</p>
      ) : rooms === null ? (
        <p className="recruiting__message">讀取中…</p>
      ) : rooms.length === 0 ? (
        <div className="recruiting__empty">
          <p className="recruiting__message">目前沒有開團，來當第一個開團的人吧！</p>
          <Link className="hero-button hero-button--primary" to="/rooms/new?public=1">
            建立房間
          </Link>
        </div>
      ) : (
        <div className="recruiting__row">
          {rooms.map((room) => (
            <RecruitingCard key={room.roomId} room={room} />
          ))}
        </div>
      )}
    </section>
  );
}

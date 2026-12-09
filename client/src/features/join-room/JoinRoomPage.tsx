import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { dataSource, getMockPreview } from '../../data';
import { joinRoom } from '../../data/roomState';
import { loginPath, useSessionReady, useSignedIn } from '../../auth/session';
import TopNav from '../../components/TopNav';

export function JoinRoomPage() {
  const { roomCode = '' } = useParams();
  const [code, setCode] = useState(() => roomCode.toUpperCase());
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const signedIn = useSignedIn();
  const sessionReady = useSessionReady();

  useEffect(() => {
    setCode(roomCode.toUpperCase());
    setFeedback('');
  }, [roomCode]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      setFeedback('請輸入 6 碼英文字母或數字。');
      return;
    }

    if (dataSource === 'api') {
      if (!signedIn) {
        navigate(loginPath('/join'));
        return;
      }
      setSubmitting(true);
      try {
        const result = await joinRoom(code);
        navigate(`/rooms/${encodeURIComponent(code)}${result.status === 'playing' ? '/game' : ''}`);
      } catch (error) {
        setFeedback(error instanceof Error ? error.message : '加入房間失敗，請稍後再試。');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const preview = getMockPreview();
    if (preview && code === preview.room.roomCode) {
      // 用房號加入的人是玩家，進 PL 大廳（room-lobby/routes.tsx：?view=pl）。
      // TODO(account-auth)：大廳改成依登入使用者自動判斷 GM／PL 後，拿掉 ?view=pl。
      navigate(`/rooms/${encodeURIComponent(code)}?view=pl`);
      return;
    }

    setFeedback(preview ? '找不到這個房號。' : '房間加入功能尚未接上。');
  }

  return (
    <div className="join-room">
      <TopNav />
      <main className="join-layout">
        <h1>加入劇本房間</h1>
        <p>輸入房號，現在就加入 GM / KP 開設的跑團房間。</p>
        <form className="join-panel" onSubmit={submit}>
          <label>
            <span aria-hidden="true">⚿</span>
            <input
              aria-label="房號"
              autoComplete="off"
              maxLength={6}
              placeholder="請輸入房號 (例如：A7F3K9)"
              value={code}
              onChange={(event) => {
                setCode(event.target.value.toUpperCase());
                setFeedback('');
              }}
            />
          </label>
          <button type="submit" disabled={submitting || !sessionReady || !/^[A-Z0-9]{6}$/.test(code)}>{submitting ? '加入中…' : '加入房間'}</button>
          {feedback && <p role="status">{feedback}</p>}
        </form>
      </main>
    </div>
  );
}

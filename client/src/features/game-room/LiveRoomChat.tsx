import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { io } from 'socket.io-client';
import type { RoomStateSnapshot } from '../../data/roomState';
import { deleteRoomMessage, editRoomMessage, listRoomMessages, listWhisperPeers, sendRoomMessage, type RoomApiMessage } from '../../data/roomMessages';
import type { listRoomScriptNpcs } from '../../data/scripts';

interface LiveRoomChatProps {
  code: string;
  state: RoomStateSnapshot;
  npcs: Awaited<ReturnType<typeof listRoomScriptNpcs>>;
  speaker: string;
  setSpeaker: (id: string) => void;
  speakerRequest: number;
  requestedPeer?: { id: string; sequence: number } | null;
}

/** 本機整合中的真實訊息流程；遊戲房完整介面仍待串接。 */
export default function LiveRoomChat({ code, state, npcs, speaker, setSpeaker, speakerRequest, requestedPeer }: LiveRoomChatProps) {
  const [channel, setChannel] = useState<'main' | 'ooc' | 'whisper' | 'clue'>('main');
  const [peer, setPeer] = useState('');
  const [peers, setPeers] = useState<string[]>([]);
  const [history, setHistory] = useState<{ key: string; items: RoomApiMessage[] }>({ key: '', items: [] });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [pending, setPending] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const requestNumber = useRef(0);
  const composer = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!speakerRequest) return;
    setChannel('main');
    setEditing(null);
    setError('');
    const frame = window.requestAnimationFrame(() => composer.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [speakerRequest]);
  const draftKey = channel === 'whisper' ? `whisper:${peer}` : channel;
  const currentKey = useRef(draftKey);
  currentKey.current = draftKey;
  const text = drafts[draftKey] ?? '';
  const messages = history.key === draftKey ? history.items : [];
  const isGm = state.currentUserId === state.room.gmId;
  const speakerName = npcs.find((npc) => npc.id === speaker)?.name;
  const canWhisper = channel !== 'whisper' || (!!peer && state.members.some((member) => member.userId === peer) &&
    (peer === state.room.gmId || (isGm ? state.room.settings.allowGmToPlayerWhispers : state.room.settings.allowPlayerToPlayerWhispers)));
  useEffect(() => {
    function closeMenus(event: PointerEvent) {
      document.querySelectorAll<HTMLDetailsElement>('.game-room__message-menu[open]').forEach((menu) => {
        if (!menu.contains(event.target as Node)) menu.open = false;
      });
    }
    document.addEventListener('pointerdown', closeMenus);
    return () => document.removeEventListener('pointerdown', closeMenus);
  }, []);
  useEffect(() => {
    if (requestedPeer) {
      setPeers((items) => items.includes(requestedPeer.id) ? items : [...items, requestedPeer.id]);
      setPeer(requestedPeer.id); setChannel('whisper'); setEditing(null); setError('');
    }
  }, [requestedPeer]);
  const refreshPeers = useCallback((signal: AbortSignal) => {
    listWhisperPeers(code, signal).then((threads) => {
      if (signal.aborted) return;
      const ids = threads.flatMap((thread) => thread.participantIds.filter((id) => id !== state.currentUserId));
      setPeers((items) => [...new Set([...items, ...ids])]);
    }).catch(() => { if (!signal.aborted) setError('無法讀取私訊列表。'); });
  }, [code, state.currentUserId]);
  const refresh = useCallback(async () => {
    const requestedKey = channel === 'whisper' ? `whisper:${peer}` : channel;
    if (currentKey.current !== requestedKey) return;
    const sequence = ++requestNumber.current;
    if (channel === 'whisper' && !peer) { setHistory({ key: requestedKey, items: [] }); return; }
    try {
      const result = await listRoomMessages(code, channel, state.currentUserId, peer || undefined);
      if (requestNumber.current === sequence && currentKey.current === requestedKey) { setHistory({ key: requestedKey, items: result }); setError(''); }
    } catch (reason) {
      if (requestNumber.current === sequence && currentKey.current === requestedKey) setError(reason instanceof Error ? reason.message : '讀取訊息失敗。');
    }
  }, [code, channel, peer, state.currentUserId]);

  const refreshCurrent = useRef(refresh);
  useEffect(() => {
    refreshCurrent.current = refresh;
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const socket = io({ auth: { roomCode: code } });
    const controller = new AbortController();
    socket.on('connect', () => { setConnected(true); refreshPeers(controller.signal); void refreshCurrent.current(); });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));
    socket.on('room.event', (event: { type?: string; payload?: Partial<RoomApiMessage> }) => {
      if (event.type === 'message.created' && event.payload?.channel === 'whisper') {
        const other = event.payload.senderId === state.currentUserId ? event.payload.recipientId : event.payload.senderId;
        if (other) setPeers((items) => items.includes(other) ? items : [...items, other]);
      }
      if (event.type?.startsWith('message.')) void refreshCurrent.current();
    });
    return () => { controller.abort(); requestNumber.current += 1; socket.disconnect(); };
  }, [code, refreshPeers, state.currentUserId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!connected || pending || !text.trim() || !canWhisper || (channel === 'clue' && !isGm)) return;
    setPending(true);
    try {
      await sendRoomMessage(code, channel, text.trim(), channel === 'whisper' ? peer : undefined, isGm && channel === 'main' ? speaker || undefined : undefined);
      setDrafts((previous) => previous[draftKey] === text ? { ...previous, [draftKey]: '' } : previous);
      await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : '傳送失敗。'); }
    finally { setPending(false); }
  }

  async function changeMessage(message: RoomApiMessage, remove: boolean) {
    if (remove && !window.confirm('確定刪除這則訊息？')) return;
    if (!remove && !editText.trim()) return;
    try {
      if (remove) await deleteRoomMessage(code, message.id);
      else await editRoomMessage(code, message.id, editText.trim());
      setEditing(null);
      await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : '更新失敗。'); }
  }

  return (
    <section className="game-room__panel game-room__chat" aria-label="聊天室">
      <div className="game-room__chat-tabs">
        {(['main', 'ooc', 'clue'] as const).map((item) => (
          <button type="button" key={item} aria-pressed={channel === item} onClick={() => { setChannel(item); setEditing(null); setError(''); }}>
            {item === 'main' ? '主要' : item === 'ooc' ? '場外' : '線索'}
          </button>
        ))}
        {peers.map((id) => {
          const member = state.members.find((item) => item.userId === id);
          const name = member?.characterName ?? member?.displayName ?? '已離開的成員';
          return <div className="game-room__chat-thread-tab" data-active={channel === 'whisper' && peer === id} key={id}>
            <button type="button" aria-pressed={channel === 'whisper' && peer === id} onClick={() => { setPeer(id); setChannel('whisper'); setEditing(null); setError(''); }}>{name}</button>
            <button type="button" className="game-room__chat-close" aria-label={`關閉 ${name} 的私訊`} onClick={() => {
              setPeers((items) => items.filter((item) => item !== id));
              if (channel === 'whisper' && peer === id) { setChannel('main'); setPeer(''); }
            }}>×</button>
          </div>;
        })}
      </div>
      {!connected && <p role="status">連線中或連線中斷，訊息暫停傳送</p>}
      <div className="game-room__chat-history" role="log" aria-label="聊天紀錄">
        <ol>
          {[...messages].reverse().map((message) => {
            const owner = message.senderId === state.currentUserId;
            const sender = state.members.find((member) => member.userId === message.senderId);
            const gm = message.senderId === state.room.gmId;
            const portrait = message.speakerName ? undefined : sender?.characterPortraitUrl ?? sender?.avatarUrl;
            return <li key={message.id}>
              {portrait ? <img className="game-room__avatar" src={portrait} alt="" /> : <span className="game-room__avatar" aria-hidden="true" />}
              <div className="game-room__chat-message">
                <strong><span className="game-room__role" data-role={gm ? 'GM' : 'PL'}>{message.speakerName ? 'NPC' : gm ? 'GM' : 'PL'}</span> {message.speakerName ?? sender?.characterName ?? sender?.displayName ?? '已離開或刪除的成員'}</strong>
                {editing === message.id ? <form className="game-room__edit-message" onSubmit={(event) => { event.preventDefault(); void changeMessage(message, false); }}>
                  <textarea aria-label="編輯訊息" rows={1} maxLength={1000} value={editText} onChange={(event) => {
                    setEditText(event.target.value);
                    event.currentTarget.style.height = 'auto';
                    event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`;
                  }} />
                  <div><button type="button" onClick={() => setEditing(null)}>取消</button><button type="submit">儲存</button></div>
                </form> : <p>{message.body}{message.editedAt && <small>（已編輯）</small>}</p>}
              </div>
              {(owner || (state.currentUserId === state.room.gmId && channel === 'main')) && <details className="game-room__message-menu">
                <summary aria-label="訊息選單"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg></summary>
                <div className="game-room__message-actions">
                  {owner && <button type="button" className="game-room__message-action" aria-label="編輯" title="編輯" data-tooltip="編輯" onClick={(event) => { setEditing(message.id); setEditText(message.body); event.currentTarget.closest('details')?.removeAttribute('open'); }}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1 11-11a2.8 2.8 0 0 0-4-4L4 15zM13.5 5.5l5 5" /></svg>
                  </button>}
                  <button type="button" className="game-room__message-action game-room__message-delete" aria-label="刪除" title="刪除" data-tooltip="刪除" onClick={(event) => { event.currentTarget.closest('details')?.removeAttribute('open'); void changeMessage(message, true); }}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5" /></svg>
                  </button>
                </div>
              </details>}
            </li>;
          })}
        </ol>
      </div>
      {error && <p role="alert">{error}</p>}
      {channel === 'clue' && !isGm ? <p className="game-room__clue-note">線索由 GM 發布，玩家可以在這裡閱讀。</p> : channel === 'whisper' && !canWhisper ? <p className="game-room__clue-note">目前無法傳送私訊，仍可閱讀先前對話。</p> : <form className="game-room__composer" onSubmit={(event) => void submit(event)}>
        <button type="button" className="game-room__attach-button" aria-label="圖片上傳尚未串接" title="圖片上傳尚未串接" disabled>＋</button>
        <div className="game-room__composer-input">
          {isGm && channel === 'main' && (
            <details className="game-room__speaker"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.currentTarget.open = false;
                  composer.current?.focus();
                }
              }}>
              <summary aria-label={`切換發言身分，目前是${speakerName ?? 'GM'}`}>{speakerName ?? 'GM'} ▴</summary>
              <div>
                {[{ id: '', name: 'GM' }, ...npcs].map((option) => (
                  <button key={option.id} type="button" aria-pressed={option.id === speaker} onClick={(event) => {
                    event.currentTarget.closest('details')?.removeAttribute('open');
                    setSpeaker(option.id);
                    composer.current?.focus();
                  }}>{option.name}</button>
                ))}
              </div>
            </details>
          )}
          <textarea ref={composer} aria-label="輸入訊息" placeholder={channel === 'clue' ? '輸入要發布的線索…' : channel === 'main' && speakerName ? `以${speakerName}的身分發言…` : '輸入訊息…'} rows={2} maxLength={1000} value={text} onChange={(event) => { const value = event.target.value; setDrafts((previous) => ({ ...previous, [draftKey]: value })); }} onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!event.repeat) event.currentTarget.form?.requestSubmit(); }
        }} /></div>
        <button type="submit" disabled={!connected || pending || !text.trim() || !canWhisper}>{channel === 'clue' ? '發布線索' : '送出'}</button>
      </form>}
    </section>
  );
}

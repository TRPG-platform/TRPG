import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import ChatAvatar from './ChatAvatar';
import type { NpcImageSource } from './npcImages';
import ImageViewer from './ImageViewer';
import { senderDisplayName, type RoomStateSnapshot } from '../../data/roomState';
import { joinRoomSocket } from '../../data/roomSocket';
import { CHAT_IMAGE_TYPES, MAX_CHAT_IMAGE_BYTES, deleteRoomMessage, editRoomMessage, listRoomMessages, listWhisperPeers, roomMessageImageUrl, sendRoomMessage, type RoomApiMessage } from '../../data/roomMessages';
import type { listRoomScriptNpcs } from '../../data/scripts';
import ConfirmDialog from '../../components/ConfirmDialog';
import { CHAT_PAGE_SIZE, applyChange, insertMessage, loadLatest, mergeLatest, prependOlder, type ChatHistory } from './chatHistory';
import { npcImageMessages, npcImagePositions } from './speakers';
import { npcObjectPosition } from '../../data/npcImagePosition';
import { addUnread, clearUnread, removeUnread, type UnreadMessage } from './unreadWhispers';

/** 捲到離最上面這麼近（px）時，載入更早的訊息 */
const LOAD_OLDER_DISTANCE = 40;

interface LiveRoomChatProps {
  code: string;
  state: RoomStateSnapshot;
  npcs: Awaited<ReturnType<typeof listRoomScriptNpcs>>;
  speaker: string;
  setSpeaker: (id: string) => void;
  speakerRequest: number;
  requestedPeer?: { id: string; sequence: number } | null;
  /** 同場景的人在主要頻道發了新訊息；用來在場景上顯示立繪 */
  onSceneSpeech: (message: RoomApiMessage) => void;
  /** 即時連線連上或重新連上；斷線期間的發言不會補送，要重新讀取 */
  onConnect: () => void;
  /** GM 的「劇本」分頁（玩家不傳，就不會有這個分頁） */
  scriptTab?: { isOpen: boolean; onOpenChange: (isOpen: boolean) => void; content: ReactNode };
}

/** 本機整合中的真實訊息流程；遊戲房完整介面仍待串接。 */
export default function LiveRoomChat({ code, state, npcs, speaker, setSpeaker, speakerRequest, requestedPeer, onSceneSpeech, onConnect, scriptTab }: LiveRoomChatProps) {
  const isScriptOpen = !!scriptTab?.isOpen;
  const closeScript = () => scriptTab?.onOpenChange(false);
  const [channel, setChannel] = useState<'main' | 'ooc' | 'whisper' | 'clue'>('main');
  const [peer, setPeer] = useState('');
  const [peers, setPeers] = useState<string[]>([]);
  /** 還沒看的訊息；有未讀的分頁邊框會閃爍 */
  const [unread, setUnread] = useState<UnreadMessage[]>([]);
  /** 正在看的私訊分頁（對方的 id）；看別的頻道或劇本分頁時是空字串 */
  const openPeer = !isScriptOpen && channel === 'whisper' ? peer : '';
  const [history, setHistory] = useState<ChatHistory<RoomApiMessage> & { key: string }>({ key: '', items: [], hasOlder: false });
  const historyRef = useRef(history);
  historyRef.current = history;
  /** 載入更早的訊息：loading 載入中、error 失敗（顯示重試） */
  const [olderStatus, setOlderStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  /** 正在載入的那一次；切換分頁後作廢，舊的結果不會放進新的分頁 */
  const olderRequest = useRef<object | null>(null);
  /** 斷線期間的編輯和刪除不會補送，重新連上後要連舊訊息一起重讀 */
  const needsFullRefresh = useRef(false);
  /** 舊訊息接在上面之前，原本第一則的位置；接上後捲回同一個位置 */
  const scrollAnchor = useRef<{ id: string; top: number } | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  /** 每個分頁各自待傳送的圖片（preview 是本機預覽網址） */
  const [images, setImages] = useState<Record<string, { file: File; preview: string }>>({});
  const imagesRef = useRef(images);
  imagesRef.current = images;
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [pending, setPending] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  /** 刪除訊息或移除附圖前的確認視窗 */
  const [confirming, setConfirming] = useState<{ message: RoomApiMessage; action: 'delete' | 'remove-image' } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  /** 點縮圖後放大顯示的圖片網址 */
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const requestNumber = useRef(0);
  /** 讀取途中收到的新訊息；讀到的結果可能還沒有它們，回來後要補上 */
  const receivedWhileLoading = useRef<RoomApiMessage[]>([]);
  const composer = useRef<HTMLTextAreaElement>(null);
  /** 聊天紀錄：舊的在上、新的在下；使用者停在最底部時，新訊息進來就自動捲到底 */
  const historyBox = useRef<HTMLDivElement>(null);
  const isAtBottom = useRef(true);
  const scrollToBottom = useCallback(() => {
    const box = historyBox.current;
    if (box && isAtBottom.current) box.scrollTop = box.scrollHeight;
  }, []);
  useEffect(() => {
    if (!speakerRequest) return;
    setChannel('main');
    setEditing(null);
    setError('');
    const frame = window.requestAnimationFrame(() => composer.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [speakerRequest]);
  const draftKey = channel === 'whisper' ? `whisper:${peer}` : channel;
  /** 正在看的分頁；GM 看劇本分頁時沒有在看任何聊天，是空字串 */
  const openTab = isScriptOpen ? '' : draftKey;
  const openTabRef = useRef(openTab);
  openTabRef.current = openTab;
  useEffect(() => { setUnread((items) => clearUnread(items, openTab)); }, [openTab]);
  const currentKey = useRef(draftKey);
  currentKey.current = draftKey;
  const text = drafts[draftKey] ?? '';
  const image = images[draftKey];
  const canSend = !!text.trim() || !!image;
  const messages = history.key === draftKey ? history.items : [];
  const npcImages = npcImageMessages(messages);
  const npcPositions = npcImagePositions(messages);
  // 切換分頁時回到最底部
  useEffect(() => {
    isAtBottom.current = true;
    olderRequest.current = null;
    scrollAnchor.current = null;
    setOlderStatus('idle');
  }, [draftKey]);
  const findMessageRow = (id: string) => historyBox.current?.querySelector<HTMLElement>(`[data-message="${id}"]`);
  useLayoutEffect(() => {
    const anchor = scrollAnchor.current;
    const box = historyBox.current;
    scrollAnchor.current = null;
    const row = anchor && findMessageRow(anchor.id);
    if (box && row) box.scrollTop += row.getBoundingClientRect().top - anchor.top;
  }, [history]);
  useEffect(() => { scrollToBottom(); }, [history, scrollToBottom]);
  // 從劇本分頁回到聊天：聊天紀錄剛重新顯示，捲回最底部
  useLayoutEffect(() => {
    if (isScriptOpen) return;
    isAtBottom.current = true;
    scrollToBottom();
  }, [isScriptOpen, scrollToBottom]);
  const isGm = state.currentUserId === state.room.gmId;
  const speakerName = npcs.find((npc) => npc.id === speaker)?.name;
  const canWhisper = channel !== 'whisper' || (!!peer && state.members.some((member) => member.userId === peer) &&
    (peer === state.room.gmId || (isGm ? state.room.settings.allowGmToPlayerWhispers : state.room.settings.allowPlayerToPlayerWhispers)));
  // 離開遊戲房時釋放所有本機預覽網址
  useEffect(() => () => Object.values(imagesRef.current).forEach((item) => URL.revokeObjectURL(item.preview)), []);
  function setImage(key: string, file: File | null) {
    setImages((current) => {
      const next = { ...current };
      if (next[key]) URL.revokeObjectURL(next[key].preview);
      if (file) next[key] = { file, preview: URL.createObjectURL(file) };
      else delete next[key];
      return next;
    });
  }
  function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!CHAT_IMAGE_TYPES.includes(file.type) || file.size > MAX_CHAT_IMAGE_BYTES) {
      setError('只接受 JPG、PNG、WebP、GIF，且不能超過 5 MB');
      return;
    }
    setImage(draftKey, file);
    setError('');
    // 焦點移到輸入框，按 Enter 才會送出；留在「＋」上的話會再打開選檔視窗
    composer.current?.focus();
  }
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
    receivedWhileLoading.current = [];
    if (channel === 'whisper' && !peer) { setHistory({ key: requestedKey, items: [], hasOlder: false }); return; }
    try {
      const loaded = historyRef.current.key === requestedKey ? historyRef.current.items : [];
      const isFull = needsFullRefresh.current;
      const result = await loadLatest(
        (before) => listRoomMessages(code, channel, state.currentUserId, peer || undefined, undefined, before), loaded, isFull);
      if (requestNumber.current === sequence && currentKey.current === requestedKey) {
        if (isFull) needsFullRefresh.current = false;
        // 讀取途中推送來的新訊息，讀到的結果可能還沒有，補回去
        const latest = receivedWhileLoading.current.reduce(insertMessage, result);
        setHistory((current) => ({ key: requestedKey, ...(current.key === requestedKey ? mergeLatest(current, latest) : latest) }));
        setError('');
      }
    } catch (reason) {
      if (requestNumber.current === sequence && currentKey.current === requestedKey) setError(reason instanceof Error ? reason.message : '讀取訊息失敗。');
    }
  }, [code, channel, peer, state.currentUserId]);

  /** 這則訊息屬於哪個分頁（和 draftKey 同格式） */
  const keyOf = useCallback((message: RoomApiMessage) => (message.channel === 'whisper'
    ? `whisper:${message.senderId === state.currentUserId ? message.recipientId : message.senderId}`
    : message.channel), [state.currentUserId]);
  /**
   * 新訊息直接放進目前分頁（#259），不用每次都重新讀取整頁。
   * 別的分頁不用處理：切換過去時會重新讀取。這個分頁還在讀取中，就先記下來，讀完再補上。
   */
  const addMessage = useCallback((message: RoomApiMessage) => {
    const key = keyOf(message);
    if (key !== currentKey.current) return;
    receivedWhileLoading.current.push(message);
    setHistory((current) => (current.key === key ? { key, ...insertMessage(current, message) } : current));
  }, [keyOf]);
  /** 已經在畫面上的訊息被編輯或刪除（自己剛改的，或推送來的） */
  const changeMessage = useCallback((type: string | undefined, message: Partial<RoomApiMessage> | undefined) => {
    if (type === 'message.deleted' && message?.id) {
      receivedWhileLoading.current = receivedWhileLoading.current.filter((item) => item.id !== message.id);
    }
    setHistory((current) => {
      const next = applyChange(current, type, message);
      return next === current ? current : { key: current.key, ...next };
    });
  }, []);

  const notifySpeech = useRef(onSceneSpeech);
  notifySpeech.current = onSceneSpeech;
  const notifyConnect = useRef(onConnect);
  notifyConnect.current = onConnect;
  const refreshCurrent = useRef(refresh);
  useEffect(() => {
    refreshCurrent.current = refresh;
    void refresh();
  }, [refresh]);

  useEffect(() => {
    // 和房間狀態、擲骰共用同一條連線（#259）
    const room = joinRoomSocket(code);
    const controller = new AbortController();
    room.on('connect', () => { setConnected(true); notifyConnect.current(); refreshPeers(controller.signal); void refreshCurrent.current(); });
    room.on('disconnect', () => setConnected(false));
    // 網路恢復或切回分頁：補抓這段時間可能漏掉的訊息
    room.on('resync', () => { void refreshCurrent.current(); });
    room.on('connect_error', () => setConnected(false));
    room.on('room.event', (event: { type?: string; payload?: Partial<RoomApiMessage>; isSameScene?: boolean }) => {
      if (event.type === 'message.created' && event.payload?.channel === 'whisper') {
        const other = event.payload.senderId === state.currentUserId ? event.payload.recipientId : event.payload.senderId;
        if (other) setPeers((items) => items.includes(other) ? items : [...items, other]);
      }
      if (event.type === 'message.created' && event.payload?.id) {
        const incoming = event.payload as RoomApiMessage;
        const reading = openTabRef.current;
        setUnread((items) => addUnread(items, incoming, state.currentUserId, reading));
      }
      if (event.type === 'message.deleted' && event.payload?.id) {
        const deletedId = event.payload.id;
        setUnread((items) => removeUnread(items, deletedId));
      }
      // isSameScene 只有主要頻道的新訊息才有
      if (event.type === 'message.created' && event.isSameScene && event.payload) {
        notifySpeech.current(event.payload as RoomApiMessage);
      }
      // 推送的內容伺服器已經過濾過（私訊只送當事人），直接更新畫面，不用重新讀取
      if (event.type === 'message.created' && event.payload?.id) addMessage(event.payload as RoomApiMessage);
      // 編輯和刪除直接改畫面上的那一則（包括更早之前載入、不在最新一頁的）
      else changeMessage(event.type, event.payload);
    });
    return () => { controller.abort(); requestNumber.current += 1; room.release(); };
  }, [code, refreshPeers, state.currentUserId, addMessage, changeMessage]);

  async function loadOlder() {
    const oldest = messages[0];
    if (!oldest || !history.hasOlder || olderRequest.current) return;
    const request = {};
    olderRequest.current = request;
    setOlderStatus('loading');
    try {
      const page = await listRoomMessages(code, channel, state.currentUserId, peer || undefined, undefined, oldest.id);
      if (olderRequest.current !== request) return;
      const first = historyRef.current.items[0];
      const row = first && findMessageRow(first.id);
      if (row) scrollAnchor.current = { id: first.id, top: row.getBoundingClientRect().top };
      setHistory((current) => (current.key === draftKey ? { key: current.key, ...prependOlder(current, page) } : current));
      setOlderStatus('idle');
    } catch {
      if (olderRequest.current === request) setOlderStatus('error');
    } finally {
      if (olderRequest.current === request) olderRequest.current = null;
    }
  }

  useEffect(() => { if (!connected) needsFullRefresh.current = true; }, [connected]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!connected || pending || !canSend || !canWhisper || (channel === 'clue' && !isGm)) return;
    setPending(true);
    // 先清掉上一次的錯誤，重新傳送成功後才不會留在畫面上
    setError('');
    const sentKey = draftKey;
    const sentImage = image;
    try {
      const sent = await sendRoomMessage(code, channel, text.trim(), channel === 'whisper' ? peer : undefined, isGm && channel === 'main' ? speaker || undefined : undefined, sentImage?.file);
      setDrafts((previous) => previous[sentKey] === text ? { ...previous, [sentKey]: '' } : previous);
      if (sentImage && imagesRef.current[sentKey] === sentImage) setImage(sentKey, null);
      addMessage(sent);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '傳送失敗。'); }
    finally { setPending(false); }
  }

  async function saveEdit(message: RoomApiMessage) {
    if (!editText.trim() && !message.hasImage) return;
    setError('');
    try {
      changeMessage('message.updated', await editRoomMessage(code, message.id, editText.trim()));
      setEditing(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '更新失敗。'); }
  }

  async function confirmChange() {
    if (!confirming) return;
    const { message, action } = confirming;
    setConfirmBusy(true);
    setConfirmError('');
    try {
      // 刪除附件時，如果訊息只有這張圖片、沒有文字，就整則刪除
      if (action === 'delete' || !message.body.trim()) changeMessage('message.deleted', await deleteRoomMessage(code, message.id));
      else changeMessage('message.updated', await editRoomMessage(code, message.id, message.body, true));
      if (editing === message.id) setEditing(null);
      setConfirming(null);
    } catch (reason) { setConfirmError(reason instanceof Error ? reason.message : '更新失敗。'); }
    finally { setConfirmBusy(false); }
  }

  /** 發言者的頭像、身分標籤、名稱（列表和確認視窗共用） */
  function describeSender(message: RoomApiMessage) {
    const sender = state.members.find((member) => member.userId === message.senderId);
    const gm = message.senderId === state.room.gmId;
    const npcImage = message.speakerNpcId ? npcImages.get(message.speakerNpcId) : undefined;
    return {
      portrait: message.speakerName ? undefined : sender?.characterPortraitUrl ?? sender?.avatarUrl ?? undefined,
      npc: message.speakerNpcId && npcImage ? { code, npcId: message.speakerNpcId, messageId: npcImage } : undefined,
      portraitPosition: message.speakerNpcId ? npcObjectPosition(npcPositions.get(message.speakerNpcId)) : undefined,
      dataRole: gm ? 'GM' : 'PL',
      role: message.speakerName ? 'NPC' : gm ? 'GM' : 'PL',
      name: message.speakerName ?? sender?.characterName ?? senderDisplayName(state, message.senderId),
    };
  }

  async function deleteNow(message: RoomApiMessage) {
    setError('');
    try {
      changeMessage('message.deleted', await deleteRoomMessage(code, message.id));
      if (editing === message.id) setEditing(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '刪除失敗。'); }
  }

  function askToConfirm(message: RoomApiMessage, action: 'delete' | 'remove-image') {
    setConfirmError('');
    setConfirming({ message, action });
  }

  return (
    <>
    <section className="game-room__panel game-room__chat" aria-label="聊天室" data-script-open={isScriptOpen || undefined}>
      <div className="game-room__chat-tabs">
        {scriptTab && <button type="button" className="gm-script__tab" aria-pressed={isScriptOpen} title="劇本分頁只有 GM 看得到"
          onClick={() => { scriptTab.onOpenChange(true); setChannel('main'); setEditing(null); setError(''); }}>
          <span className="gm-script__tab-icon" aria-hidden="true">📜</span>劇本
        </button>}
        {(['main', 'ooc', 'clue'] as const).map((item) => {
          const name = item === 'main' ? '主要' : item === 'ooc' ? '場外' : '線索';
          const isUnread = unread.some((message) => message.tab === item);
          return <button type="button" key={item} aria-pressed={openTab === item} data-unread={isUnread || undefined} aria-label={isUnread ? `${name}（有未讀訊息）` : undefined}
            onClick={() => { closeScript(); setChannel(item); setEditing(null); setError(''); }}>
            {name}
          </button>;
        })}
        {peers.map((id) => {
          const member = state.members.find((item) => item.userId === id);
          const name = member?.characterName ?? member?.displayName ?? '已離開的成員';
          const isUnread = unread.some((item) => item.tab === `whisper:${id}`);
          return <div className="game-room__chat-thread-tab" data-active={openPeer === id} data-unread={isUnread || undefined} key={id}>
            <button type="button" aria-pressed={openPeer === id} aria-label={isUnread ? `${name}（有未讀私訊）` : undefined} onClick={() => { closeScript(); setPeer(id); setChannel('whisper'); setEditing(null); setError(''); }}>{name}</button>
            <button type="button" className="game-room__chat-close" aria-label={`關閉 ${name} 的私訊`} onClick={() => {
              setPeers((items) => items.filter((item) => item !== id));
              setUnread((items) => clearUnread(items, `whisper:${id}`));
              if (channel === 'whisper' && peer === id) { setChannel('main'); setPeer(''); }
            }}><svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
          </div>;
        })}
      </div>
      {scriptTab?.content}
      {!connected && <p role="status">連線中或連線中斷，訊息暫停傳送</p>}
      <div className="game-room__chat-history" role="log" aria-label="聊天紀錄" ref={historyBox} onScroll={(event) => {
        const box = event.currentTarget;
        isAtBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
        if (box.scrollTop < LOAD_OLDER_DISTANCE && olderStatus === 'idle') void loadOlder();
      }}>
        {messages.length > 0 && (history.hasOlder
          ? <button type="button" className="game-room__chat-older" disabled={olderStatus === 'loading'} onClick={() => void loadOlder()}>
            {olderStatus === 'loading' ? '載入更早的訊息…' : olderStatus === 'error' ? '載入失敗，再試一次' : '載入更早的訊息'}
          </button>
          : messages.length >= CHAT_PAGE_SIZE && <p className="game-room__chat-older">已經是最早的訊息</p>)}
        <ol>
          {messages.map((message) => {
            const owner = message.senderId === state.currentUserId;
            const { portrait, npc, portraitPosition, dataRole, role, name } = describeSender(message);
            return <li key={message.id} data-message={message.id}>
              <ChatAvatar url={portrait} npc={npc} position={portraitPosition} />
              <div className="game-room__chat-message">
                <strong><span className="game-room__role" data-role={dataRole}>{role}</span> {name}</strong>
                {editing === message.id ? <form className="game-room__edit-message" onSubmit={(event) => { event.preventDefault(); void saveEdit(message); }}>
                  <textarea aria-label="編輯訊息" rows={1} maxLength={1000} value={editText} onChange={(event) => {
                    setEditText(event.target.value);
                    event.currentTarget.style.height = 'auto';
                    event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`;
                  }} />
                  <div><button type="button" onClick={() => setEditing(null)}>取消</button><button type="submit">儲存</button></div>
                </form> : (message.body || message.editedAt) && <p>{message.body}{message.editedAt && <small>（已編輯）</small>}</p>}
                {message.hasImage && <span className="game-room__chat-image-wrap">
                  <button type="button" className="game-room__chat-image-button" aria-label="放大圖片" onClick={() => setViewingImage(roomMessageImageUrl(code, message.id))}>
                    <img className="game-room__chat-image" src={roomMessageImageUrl(code, message.id)} alt="訊息附圖" onLoad={scrollToBottom} />
                  </button>
                  {/* 自己的訊息：滑鼠移到圖片上，右上角出現刪除附件（只有圖片沒有文字時，會整則刪除） */}
                  {owner && editing !== message.id && <button type="button" className="game-room__chat-image-remove" aria-label="刪除附件"
                    onClick={() => askToConfirm(message, 'remove-image')}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5" /></svg>
                  </button>}
                </span>}
              </div>
              {(owner || (state.currentUserId === state.room.gmId && channel === 'main')) && <details className="game-room__message-menu">
                <summary aria-label="訊息選單"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg></summary>
                <div className="game-room__message-actions">
                  {owner && <button type="button" className="game-room__message-action" aria-label="編輯" data-tooltip="編輯" onClick={(event) => { setEditing(message.id); setEditText(message.body); event.currentTarget.closest('details')?.removeAttribute('open'); }}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1 11-11a2.8 2.8 0 0 0-4-4L4 15zM13.5 5.5l5 5" /></svg>
                  </button>}
                  <button type="button" className="game-room__message-action game-room__message-delete" aria-label="刪除" data-tooltip="刪除" onClick={(event) => {
                    event.currentTarget.closest('details')?.removeAttribute('open');
                    if (event.shiftKey) void deleteNow(message); else askToConfirm(message, 'delete');
                  }}>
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
        {image && <div className="game-room__attachment">
          {/* 預覽圖出現後聊天紀錄會變矮，原本停在最底部的話要再捲到底 */}
          <img src={image.preview} alt="待傳送的圖片" onLoad={scrollToBottom} />
          <button type="button" onClick={() => setImage(draftKey, null)}>移除圖片</button>
        </div>}
        <input ref={fileInput} type="file" accept={CHAT_IMAGE_TYPES.join(',')} hidden onChange={selectImage} />
        <button type="button" className="game-room__attach-button" aria-label="選擇圖片" title="選擇圖片（JPG、PNG、WebP、GIF，≤5 MB）" disabled={pending} onClick={() => fileInput.current?.click()}>＋</button>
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
              {/* Safari 點按鈕不會給焦點，選單會先被 onBlur 關掉，所以按下時保留原本的焦點 */}
              <div onMouseDown={(event) => event.preventDefault()}>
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
          // Safari 選字的 Enter 不算 isComposing，要另外看 keyCode 229
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) { event.preventDefault(); if (!event.repeat) event.currentTarget.form?.requestSubmit(); }
        }} /></div>
        <button type="submit" disabled={!connected || pending || !canSend || !canWhisper}>{channel === 'clue' ? '發布線索' : '送出'}</button>
      </form>}
    </section>
    {viewingImage && <ImageViewer src={viewingImage} onClose={() => setViewingImage(null)} />}
    {confirming && <div className="game-room__chat-confirm">
      <ConfirmDialog
        title={confirming.action === 'delete' ? '刪除訊息' : '刪除附件'}
        confirmLabel="刪除"
        busy={confirmBusy}
        busyLabel="刪除中…"
        error={confirmError}
        onConfirm={() => void confirmChange()}
        onCancel={() => setConfirming(null)}
      >
        {/* ConfirmDialog 把內容放在 <p> 裡，所以這裡只能用 span */}
        <span className="game-room__chat-confirm-question">
          {confirming.action === 'delete' ? '確定要刪除這則訊息嗎？' : '確定要刪除這個附件嗎？'}
        </span>
        <MessagePreview message={confirming.message} sender={describeSender(confirming.message)}
          imageUrl={confirming.message.hasImage ? roomMessageImageUrl(code, confirming.message.id) : undefined} />
      </ConfirmDialog>
    </div>}
    </>
  );
}

/** 確認視窗裡的訊息預覽：頭像、名稱、時間、文字、縮圖 */
function MessagePreview({ message, sender, imageUrl }: {
  message: RoomApiMessage;
  sender: { portrait?: string; npc?: NpcImageSource; portraitPosition?: string; dataRole: string; role: string; name: string };
  imageUrl?: string;
}) {
  const time = new Date(message.createdAt).toLocaleTimeString('zh-TW', { hour: 'numeric', minute: '2-digit' });
  return (
    <span className="game-room__chat-confirm-preview">
      <ChatAvatar url={sender.portrait} npc={sender.npc} position={sender.portraitPosition} />
      <span className="game-room__chat-confirm-body">
        <span><strong><span className="game-room__role" data-role={sender.dataRole}>{sender.role}</span> {sender.name}</strong> <time dateTime={message.createdAt}>{time}</time></span>
        {message.body && <span className="game-room__chat-confirm-text">{message.body}</span>}
        {imageUrl && <img className="game-room__chat-image" src={imageUrl} alt="訊息附圖" />}
      </span>
    </span>
  );
}

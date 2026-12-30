import {
  useEffect,
  useRef,
  useState,
  type RefObject,
  type FormEvent,
  type KeyboardEvent,
  type ChangeEvent,
} from 'react';
import { roomNpcs } from '../../data/roomNpcs';
import {
  readRoomMessages,
  isRoomMessageChange,
  publishPreviewMessage,
  updatePublicMessage,
  type RoomMessage,
} from '../../data/roomChatPreview';

export interface PrivateThread {
  recipients: string[];
  id: string;
}

interface RoomChatProps {
  senderId: string;
  onUpdateWhisper: (message: RoomMessage) => void;
  whispers: RoomMessage[];
  whisperEnabled: boolean;
  onWhisper: (message: RoomMessage) => void;
  roomId: string;
  speakerId: string;
  onChooseSpeaker: (id: string) => void;
  composer: RefObject<HTMLTextAreaElement | null>;
  role: 'GM' | 'PL';
  name: string;
  threads: PrivateThread[];
  activeTab: string;
  onTabChange: (tab: string) => void;
  onCloseThread: (id: string) => void;
}

export default function RoomChat({
  senderId,
  onUpdateWhisper,
  whispers,
  whisperEnabled,
  onWhisper,
  roomId,
  speakerId,
  onChooseSpeaker,
  composer,
  role,
  name,
  threads,
  activeTab,
  onTabChange,
  onCloseThread,
}: RoomChatProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [images, setImages] = useState<Record<string, string>>({});
  const fileInput = useRef<HTMLInputElement>(null);
  const selectionVersion = useRef(0);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [publicMessages, setPublicMessages] = useState<RoomMessage[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const menu = useRef<HTMLDetailsElement>(null);
  const editBox = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const box = editBox.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight}px`;
  }, [editing, editText]);

  useEffect(() => {
    function closeMenus(event: PointerEvent) {
      document
        .querySelectorAll<HTMLDetailsElement>('.game-room__message-menu[open]')
        .forEach((item) => {
          if (!item.contains(event.target as Node)) item.open = false;
        });
    }
    document.addEventListener('pointerdown', closeMenus);
    return () => document.removeEventListener('pointerdown', closeMenus);
  }, []);
  useEffect(() => {
    function refresh() {
      try {
        setPublicMessages(readRoomMessages(roomId));
      } catch {
        setError('無法讀取本機聊天紀錄。');
      }
    }
    function receive(event: StorageEvent) {
      if (isRoomMessageChange(roomId, event.key)) refresh();
    }
    window.addEventListener('storage', receive);
    refresh();
    return () => window.removeEventListener('storage', receive);
  }, [roomId]);
  const history = useRef<HTMLDivElement>(null);
  const thread = threads.find(({ id }) => id === activeTab);
  const isOoc = activeTab === 'ooc';
  const isClues = activeTab === 'clues';
  const isPublic = activeTab === 'main' || isClues;
  const isReadOnly = (isClues && role === 'PL') || (!!thread && !whisperEnabled);
  const npc =
    role === 'GM' && activeTab === 'main'
      ? roomNpcs.find((entry) => entry.id === speakerId)
      : undefined;
  const draft = drafts[activeTab] ?? '';
  const image = images[activeTab];
  const canSend = draft.trim().length > 0 || !!image;

  function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setError('只接受 JPG、PNG、WebP，且不能超過 5 MB。');
      return;
    }
    const tab = activeTab;
    const version = ++selectionVersion.current;
    const reader = new FileReader();
    reader.onload = () => {
      if (version !== selectionVersion.current || typeof reader.result !== 'string') return;
      setImages((current) => ({ ...current, [tab]: reader.result as string }));
      setError('');
    };
    reader.onerror = () => setError('讀取圖片失敗，請再試一次。');
    reader.readAsDataURL(file);
    // 焦點移到輸入框，按 Enter 才會送出；留在「＋」上的話會再打開選檔視窗
    composer.current?.focus();
  }
  function selectTab(tab: string) {
    onTabChange(tab);
    if (history.current) history.current.scrollTop = 0;
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend || isReadOnly) return;
    const message: RoomMessage = {
      tab: activeTab,
      id: crypto.randomUUID(),
      senderId,
      body: draft.trim(),
      image,
      time: Date.now(),
      name: npc?.name ?? name,
      npcId: npc?.id,
      role: npc ? 'NPC' : role,
    };
    if (thread) {
      try {
        onWhisper(message);
      } catch {
        setError('無法傳送密語，請確認頻道仍開放。');
        return;
      }
    } else if (isPublic) {
      try {
        publishPreviewMessage(roomId, role, message);
        setPublicMessages(readRoomMessages(roomId));
      } catch {
        setError('無法發布訊息，請確認瀏覽器允許本機儲存。');
        return;
      }
    } else setMessages((current) => [message, ...current]);
    setError('');
    setDrafts((current) => ({ ...current, [activeTab]: '' }));
    setImages((current) => {
      const next = { ...current };
      delete next[activeTab];
      return next;
    });
    if (history.current) history.current.scrollTop = 0;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key !== 'Enter' ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    )
      return;
    event.preventDefault();
    if (!event.repeat) event.currentTarget.form?.requestSubmit();
  }

  function isOwnMessage(message: RoomMessage) {
    return message.senderId
      ? message.senderId === senderId
      : message.role === 'NPC'
        ? role === 'GM'
        : message.role === role && message.name === name;
  }

  function updateMessage(message: RoomMessage, deleted: boolean) {
    const body = editText.trim();
    if (!deleted && !body && !message.image) return;
    if (deleted && !window.confirm('確定要刪除這則訊息嗎？')) return;
    const updated: RoomMessage = deleted
      ? { ...message, body: '', image: undefined, deleted: true }
      : { ...message, body, edited: true };
    try {
      if (thread) onUpdateWhisper(updated);
      else if (isPublic) {
        updatePublicMessage(roomId, updated);
        setPublicMessages(readRoomMessages(roomId));
      } else
        setMessages((current) =>
          deleted
            ? current.filter((item) => item.id !== message.id)
            : current.map((item) => (item.id === updated.id ? updated : item)),
        );
      setEditing(null);
      setError('');
    } catch {
      setError('更新訊息失敗，請再試一次。');
    }
  }

  return (
    <section className="game-room__panel game-room__chat" aria-label="聊天">
      <div className="game-room__chat-tabs" role="group" aria-label="聊天分頁">
        <button type="button" aria-pressed={activeTab === 'main'} onClick={() => selectTab('main')}>
          主要
        </button>
        <button type="button" aria-pressed={isOoc} onClick={() => selectTab('ooc')}>
          場外
        </button>
        <button type="button" aria-pressed={isClues} onClick={() => selectTab('clues')}>
          線索
        </button>
        {threads.map(({ id, recipients: members }) => (
          <div className="game-room__chat-thread-tab" data-active={activeTab === id} key={id}>
            <button
              type="button"
              title={members.join('、')}
              aria-pressed={activeTab === id}
              onClick={() => selectTab(id)}
            >
              {members.join('、')}
            </button>
            <button
              type="button"
              className="game-room__chat-close"
              aria-label={`關閉 ${members.join('、')} 私密對話`}
              onClick={() => onCloseThread(id)}
            >
              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        ))}
      </div>
      <div
        className="game-room__chat-history"
        role="log"
        aria-label={
          thread ? '私密訊息紀錄' : isOoc ? '場外訊息紀錄' : isClues ? '線索紀錄' : '主要訊息紀錄'
        }
        ref={history}
        tabIndex={0}
      >
        <ol>
          {(thread ? whispers : isPublic ? publicMessages : messages)
            .filter((message) => message.tab === activeTab && !message.deleted)
            .map((message) => (
              <li key={message.id}>
                {message.npcId && roomNpcs.some((n) => n.id === message.npcId) ? (
                  <img
                    className="game-room__avatar"
                    alt=""
                    src={roomNpcs.find((n) => n.id === message.npcId)?.portrait}
                  />
                ) : (
                  <span className="game-room__avatar" aria-hidden="true" />
                )}
                <div className="game-room__chat-message">
                  <strong>
                    <span className="game-room__role" data-role={message.role}>
                      {message.role}
                    </span>{' '}
                    <span className="game-room__chat-name" data-role={message.role}>
                      {message.name}
                    </span>
                  </strong>
                  {message.deleted ? (
                    <p>此訊息已刪除</p>
                  ) : editing === message.id ? (
                    <form
                      className="game-room__edit-message"
                      onSubmit={(event) => {
                        event.preventDefault();
                        updateMessage(message, false);
                      }}
                    >
                      <textarea
                        ref={editBox}
                        rows={1}
                        aria-label="編輯訊息內容"
                        maxLength={1000}
                        value={editText}
                        onChange={(event) => setEditText(event.target.value)}
                      />
                      <div>
                        <button type="button" onClick={() => setEditing(null)}>
                          取消
                        </button>
                        <button type="submit">儲存</button>
                      </div>
                    </form>
                  ) : (
                    <p>
                      {message.body}
                      {message.edited && <small>（已編輯）</small>}
                    </p>
                  )}
                  {!message.deleted && message.image && (
                    <a href={message.image} target="_blank" rel="noreferrer">
                      <img
                        className="game-room__chat-image"
                        src={message.image}
                        alt="訊息附圖，點擊放大"
                      />
                    </a>
                  )}
                </div>
                {!message.deleted && (isOwnMessage(message) || (role === 'GM' && !thread)) && (
                  <details className="game-room__message-menu">
                    <summary aria-label="訊息選單">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="5" cy="12" r="1.6" />
                        <circle cx="12" cy="12" r="1.6" />
                        <circle cx="19" cy="12" r="1.6" />
                      </svg>
                    </summary>
                    <div className="game-room__message-actions">
                      {isOwnMessage(message) && (
                        <button
                          type="button"
                          className="game-room__message-action"
                          aria-label="編輯"
                          title="編輯"
                          data-tooltip="編輯"
                          onClick={(event) => {
                            setEditing(message.id);
                            setEditText(message.body);
                            event.currentTarget.closest('details')?.removeAttribute('open');
                          }}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M4 20l4-1 11-11a2.8 2.8 0 0 0-4-4L4 15zM13.5 5.5l5 5" />
                          </svg>
                        </button>
                      )}
                      <button
                        type="button"
                        className="game-room__message-action game-room__message-delete"
                        aria-label="刪除"
                        title="刪除"
                        data-tooltip="刪除"
                        onClick={(event) => {
                          event.currentTarget.closest('details')?.removeAttribute('open');
                          updateMessage(message, true);
                        }}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5" />
                        </svg>
                      </button>
                    </div>
                  </details>
                )}
              </li>
            ))}
        </ol>
      </div>
      {error && <p role="alert">{error}</p>}
      {isReadOnly ? (
        <p className="game-room__clue-note">
          {thread ? '密語已關閉，仍可閱讀先前的對話。' : '線索由 GM 發布，玩家可以在這裡閱讀。'}
        </p>
      ) : (
        <form className="game-room__composer" onSubmit={sendMessage}>
          {thread && (
            <small className="game-room__chat-members">傳送給 {thread.recipients.join('、')}</small>
          )}
          {image && (
            <div className="game-room__attachment">
              <img src={image} alt="待傳送的圖片" />
              <button
                type="button"
                onClick={() =>
                  setImages((current) => {
                    const next = { ...current };
                    delete next[activeTab];
                    return next;
                  })
                }
              >
                移除圖片
              </button>
            </div>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={selectImage}
          />
          <button
            type="button"
            className="game-room__attach-button"
            aria-label="選擇圖片"
            onClick={() => fileInput.current?.click()}
          >
            ＋
          </button>
          <div className="game-room__composer-input">
            {role === 'GM' && activeTab === 'main' && (
              <details
                className="game-room__speaker"
                ref={menu}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget))
                    event.currentTarget.open = false;
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.currentTarget.open = false;
                    composer.current?.focus();
                  }
                }}
              >
                <summary aria-label={`切換發言身分，目前是${npc?.name ?? 'GM'}`}>
                  {npc?.name ?? 'GM'} ▴
                </summary>
                {/* Safari 點按鈕不會給焦點，選單會先被 onBlur 關掉，所以按下時保留原本的焦點 */}
                <div onMouseDown={(event) => event.preventDefault()}>
                  {[{ id: 'gm', name: 'GM' }, ...roomNpcs].map((speaker) => (
                    <button
                      type="button"
                      key={speaker.id}
                      aria-pressed={speaker.id === speakerId}
                      onClick={() => {
                        if (menu.current) menu.current.open = false;
                        onChooseSpeaker(speaker.id);
                      }}
                    >
                      {speaker.name}
                    </button>
                  ))}
                </div>
              </details>
            )}
            <textarea
              ref={composer}
              aria-label="輸入訊息"
              placeholder={
                isClues ? '輸入要發布的線索…' : npc ? `以${npc.name}的身分發言…` : '輸入訊息…'
              }
              rows={2}
              maxLength={1000}
              value={draft}
              onChange={(event) => {
                const value = event.target.value;
                setDrafts((current) => ({ ...current, [activeTab]: value }));
              }}
              onKeyDown={handleKeyDown}
            />
          </div>
          <button type="submit" disabled={!canSend}>
            {isClues ? '發布線索' : '送出'}
          </button>
        </form>
      )}
    </section>
  );
}

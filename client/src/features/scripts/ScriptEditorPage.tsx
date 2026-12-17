import { uploadScriptImage } from '../../data/scriptImageUpload';
import { useScriptApi, loadApiDraft, saveApiDraft, deleteApiScript } from '../../data/scriptApi';
import { useEffect, useRef, useState, type ChangeEvent, type SetStateAction } from 'react';
import { Link, useBeforeUnload, useBlocker, useLocation, useNavigate, useParams } from 'react-router';
import {
  scriptRequiredErrors, assignSceneChapters, createScriptDraft, getScriptDraft, getScriptTimes, saveScript, deleteScript,
  type ScriptEditorDraft as Draft, type ScriptEntry as Entry,
} from '../../data/scriptLibrary';
import ConfirmDialog from '../../components/ConfirmDialog';
import TopNav from '../../components/TopNav';
import ScriptSceneManager from './ScriptSceneManager';
import ScriptNpcManager from './ScriptNpcManager';
import './script-editor.css';

const tabs = ['劇本文本', '場景設定', 'NPC 管理'] as const;
type Tab = (typeof tabs)[number];

const CHAPTER_DIGITS = '零一二三四五六七八九';
const CHAPTER_UNITS = ['', '十', '百', '千'];

function chapterName(number: number) {
  const digits = String(number);
  if (digits.length > CHAPTER_UNITS.length) {
    return `第${Array.from(digits, (digit) => CHAPTER_DIGITS[Number(digit)]).join('')}章`;
  }

  const numeral = Array.from(digits, (digit, index) =>
    digit === '0' ? '零' : CHAPTER_DIGITS[Number(digit)] + CHAPTER_UNITS[digits.length - index - 1],
  )
    .join('')
    .replace(/零+/g, '零')
    .replace(/零$/, '')
    .replace(/^一十/, '十');
  return `第${numeral}章`;
}

function newEntry(name: string): Entry {
  return { id: crypto.randomUUID(), name, notes: '' };
}

function formatScriptTime(iso: string) {
  if (!iso || Number.isNaN(Date.parse(iso))) return '尚未記錄';
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(iso));
}
function validRange(min: string, max: string, limit: number) {
  const start = Number(min);
  const end = Number(max);
  return (
    Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end <= limit && start <= end
  );
}

interface ScriptEditorPageProps {
  /** 不從網址讀劇本 id 時傳入（房間大廳的編輯劇本頁）。 */
  scriptId?: string;
  /**
   * 房間大廳的編輯劇本頁（/rooms/:roomCode/script）傳入大廳網址：右下角只有「取消」「儲存」，
   * 儲存不改劇本狀態，儲存或取消後回到這個網址。沒傳時是劇本與素材管理的編輯頁。
   */
  returnPath?: string;
  /** 打開時先顯示的分頁，沒傳時是「劇本文本」。 */
  initialTab?: Tab;
}

export function ScriptEditorPage({ scriptId: scriptIdProp, returnPath, initialTab }: ScriptEditorPageProps) {
  const params = useParams();
  const scriptId = scriptIdProp ?? params.scriptId;
  const location = useLocation();
  return (
    <div className="script-editor-page">
      <EditorLoader key={`${scriptId ?? 'new'}:${location.key}`} scriptId={scriptId} returnPath={returnPath} initialTab={initialTab} />
    </div>
  );
}

function EditorLoader({ scriptId, returnPath, initialTab }: ScriptEditorPageProps) {
  const [loaded, setLoaded] = useState<Awaited<ReturnType<typeof loadApiDraft>> | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!useScriptApi || !scriptId) return;
    const controller = new AbortController();
    loadApiDraft(scriptId, controller.signal).then(value => {
      if (!controller.signal.aborted) setLoaded(value);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '讀取失敗');
    });
    return () => controller.abort();
  }, [scriptId]);
  if (useScriptApi && scriptId && !loaded) {
    return (
      <>
        {returnPath ? <TopNav hasNavItems={false} hasLogoLink={false} /> : <TopNav />}
        <main>
          <p role={error ? 'alert' : 'status'}>{error || '載入劇本中…'}</p>
          {returnPath ? <Link to={returnPath}>返回房間大廳</Link> : <Link to="/scripts">返回劇本庫</Link>}
        </main>
      </>
    );
  }
  return <ScriptEditorForm scriptId={scriptId} remote={loaded ?? undefined} returnPath={returnPath} initialTab={initialTab} />;
}

function ScriptEditorForm({ scriptId, remote, returnPath, initialTab = '劇本文本' }: ScriptEditorPageProps & {
  remote?: Awaited<ReturnType<typeof loadApiDraft>>;
}) {
  const isRoomEdit = returnPath !== undefined;
  const navigate = useNavigate();
  const [id, setId] = useState(() => scriptId ?? crypto.randomUUID());
  const [saving, setSaving] = useState(false);
  const operation = useRef(false);
  const [initial] = useState(() => {
    if (remote) return remote;
    const now = new Date().toISOString();
    try {
      const draft = scriptId ? getScriptDraft(scriptId) : createScriptDraft();
      const times = scriptId ? getScriptTimes(scriptId) : { createdAt: now, updatedAt: now };
      const notFound = returnPath
        ? '找不到這份劇本，請返回房間大廳重新選擇。'
        : '找不到這份劇本，請返回劇本庫重新選擇。';
      return { draft, times, error: draft ? '' : notFound };
    } catch {
      return { draft: null, times: { createdAt: '', updatedAt: '' },
        error: '無法讀取本機劇本資料，請保留瀏覽器資料並聯絡開發人員。' };
    }
  });
  const [draft, setDraftValue] = useState(() => {
    const value = initial.draft ?? createScriptDraft();
    return { ...value, scenes: assignSceneChapters(value.chapters, value.scenes) };
  });
  const [times, setTimes] = useState(initial.times);
  const [pendingPath, setPendingPath] = useState('');
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [savedDraft, setSavedDraft] = useState(() => JSON.stringify(draft));
  const [pendingImages, setPendingImages] = useState(0);
  const hasUnsavedChanges = JSON.stringify(draft) !== savedDraft || pendingImages > 0 || saving;
  const blocker = useBlocker(hasUnsavedChanges);

  useEffect(() => {
    // 等儲存成功且離頁保護已解除，才把新劇本網址換成固定 ID，避免誤跳出提醒。
    if (pendingPath && !hasUnsavedChanges) {
      void navigate(pendingPath, { replace: true });
    }
  }, [pendingPath, hasUnsavedChanges, navigate]);

  useBeforeUnload((event) => {
    if (!hasUnsavedChanges) return;
    event.preventDefault();
    event.returnValue = '';
  });
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const chapterNameInput = useRef<HTMLInputElement>(null);
  const originalChapterName = useRef('');
  useEffect(() => {
    if (editingChapterId) { chapterNameInput.current?.focus(); chapterNameInput.current?.select(); }
  }, [editingChapterId]);
  function renameChapter(entry: Entry) {
    originalChapterName.current = entry.name;
    setEditingChapterId(entry.id);
  }
  const [chapterId, setChapterId] = useState(() => draft.chapters[0].id);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [showTags, setShowTags] = useState(false);
  const [message, setMessage] = useState('');
  const [showRequiredErrors, setShowRequiredErrors] = useState(false);
  const requiredErrors = showRequiredErrors ? scriptRequiredErrors(draft) : {};
  const text = useRef<HTMLTextAreaElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const chapter = draft.chapters.find((item) => item.id === chapterId) ?? draft.chapters[0];
  // 開場場景：依章節順序第一個有圖片的頂層場景，略過無圖場景與調查處（同開始遊戲時的預設背景）
  const openingSceneId = draft.chapters.flatMap((item) => draft.scenes.filter((scene) =>
    scene.chapterId === item.id && !scene.parentId && scene.image?.trim()))[0]?.id;

  function setDraft(update: SetStateAction<Draft>) {
    const updatedAt = new Date().toISOString();
    setDraftValue(update);
    setTimes((current) => ({ ...current, updatedAt }));
  }

  function setField<Key extends keyof Draft>(key: Key, value: Draft[Key]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function updateEntry(
    key: 'chapters',
    id: string,
    changes: Partial<Entry>,
  ) {
    setDraft((current) => ({
      ...current,
      [key]: current[key].map((entry) => (entry.id === id ? { ...entry, ...changes } : entry)),
    }));
  }

  function insert(before: string, after = '') {
    const editor = text.current;
    if (!editor) return;
    const { selectionStart, selectionEnd, value } = editor;
    const selected = value.slice(selectionStart, selectionEnd);
    updateEntry('chapters', chapter.id, {
      notes: value.slice(0, selectionStart) + before + selected + after + value.slice(selectionEnd),
    });
    editor.focus();
    requestAnimationFrame(() =>
      editor.setSelectionRange(selectionStart + before.length, selectionEnd + before.length),
    );
  }

  async function uploadCover(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setMessage('請選擇 5 MB 以下的 JPG 或 PNG 圖片。');
      return;
    }
    if (useScriptApi) {
      setPendingImages(current => current + 1);
      try { setField('cover', await uploadScriptImage(file, 'cover')); }
      catch (reason) { setMessage(reason instanceof Error ? reason.message : '封面上傳失敗，原圖仍保留。'); }
      finally { setPendingImages(current => Math.max(0, current - 1)); }
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setField('cover', reader.result);
    };
    reader.onerror = () => setMessage('讀取封面失敗，請重新選擇。');
    reader.readAsDataURL(file);
  }

  function imageBusyChanged(change: number) {
    setPendingImages((current) => Math.max(0, current + change));
  }

  async function save(publish: boolean) {
    if (operation.current) return;
    if (pendingImages > 0) {
      setMessage('圖片仍在儲存中，請稍候再儲存劇本。');
      return;
    }
    setShowRequiredErrors(publish);
    const errors = publish ? scriptRequiredErrors(draft) : {};
    if (Object.keys(errors).length) {
      setMessage('請填寫必填項目');
      if (errors.scenes && !errors.title && !errors.synopsis && !errors.cover) setTab('場景設定');
      return;
    }
    if (!validRange(draft.playerMin, draft.playerMax, 10)) {
      setMessage('請確認適用人數為 1–10 人，且最少人數不得大於最多人數。');
      return;
    }
    if (
      (draft.durationMin || draft.durationMax) &&
      !validRange(draft.durationMin, draft.durationMax, 24)
    ) {
      setMessage('請填寫 1–24 小時的起訖時間，或將兩欄都留空。');
      return;
    }
    const tags = draft.tags
      .split(/[,，]/)
      .map((value) => value.trim())
      .filter(Boolean);
    if (tags.length > 5 || tags.some((value) => value.length > 8)) {
      setMessage('最多可填五個標籤，每個標籤最多八個字。');
      return;
    }
    try {
      operation.current = true;
      setSaving(true);
      let savedId = id;
      // publish 為 false 時保留劇本原本的狀態（房間大廳的「儲存」也走這裡）
      if (useScriptApi) {
        const result = await saveApiDraft(scriptId ? id : undefined, draft, publish);
        savedId = result.id;
        setId(result.id);
        setTimes({ createdAt: result.createdAt, updatedAt: result.updatedAt });
      } else { saveScript(id, draft, publish, times); }
      setSavedDraft(JSON.stringify(draft));
      if (returnPath) {
        // 房間大廳的編輯頁：儲存後關閉編輯頁、回到大廳
        setPendingPath(returnPath);
        return;
      }
      setMessage(useScriptApi ? '已儲存至資料庫。' : '已儲存至本機瀏覽器。');
      if (!scriptId) setPendingPath(`/scripts/${encodeURIComponent(savedId)}/edit`);
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : '儲存失敗，內容仍保留。');
    } finally { operation.current = false; setSaving(false); }
  }

  async function removeScript() {
    if (operation.current) return;
    operation.current = true;
    setSaving(true);
    try {
      if (scriptId) { if (useScriptApi) await deleteApiScript(id); else deleteScript(id); }
      setSavedDraft(JSON.stringify(draft));
      setIsDeleteConfirmOpen(false);
      setPendingPath('/scripts');
    } catch (reason) {
      setDeleteError(reason instanceof Error ? reason.message : '刪除失敗，內容仍保留。');
    } finally { operation.current = false; setSaving(false); }
  }

  /** 房間大廳的編輯頁按「取消」或返回鍵：不儲存，回到大廳；有未儲存的變更時由離頁確認框詢問。 */
  function cancelRoomEdit() {
    if (returnPath) void navigate(returnPath, { replace: true });
  }

  // 房間大廳的編輯頁和大廳一樣隱藏頁面切換選項，返回鍵回到大廳
  const topNav = isRoomEdit ? (
    <TopNav hasNavItems={false} hasLogoLink={false} onBack={cancelRoomEdit} />
  ) : (
    <TopNav />
  );

  if (initial.error) {
    return (
      <>
        {topNav}
        <main className="script-editor" inert={saving || pendingImages > 0}>
          <p role="alert">{initial.error}</p>
          {returnPath ? (
            <Link to={returnPath}>返回房間大廳</Link>
          ) : (
            <Link to="/scripts">返回劇本庫</Link>
          )}
        </main>
      </>
    );
  }

  return (
    <>
      {isDeleteConfirmOpen && (
        <ConfirmDialog
          title={`刪除「${draft.title || '未命名劇本'}」？`}
          confirmLabel="確定刪除"
          onConfirm={removeScript}
          onCancel={() => setIsDeleteConfirmOpen(false)}
          error={deleteError}
        >
          {scriptId
            ? '這份劇本及尚未儲存的變更將被刪除，無法復原。'
            : '這份新劇本尚未儲存，刪除後將捨棄目前內容並返回劇本庫。'}
        </ConfirmDialog>
      )}
      {blocker.state === 'blocked' && (
        <ConfirmDialog
          title="確定離開劇本編輯頁？"
          confirmLabel="不儲存並離開"
          cancelLabel="繼續編輯"
          onConfirm={() => blocker.proceed()}
          onCancel={() => blocker.reset()}
        >
          你有尚未儲存的變更，離開後這些變更將不會保留。
        </ConfirmDialog>
      )}
      {topNav}
      <main className="script-editor">
        <div className="script-editor__grid">
          <aside className="script-editor__panel script-editor__sidebar">
            <h2>劇本章節</h2>
            <button
              type="button"
              onClick={() => {
                const next = newEntry(chapterName(draft.chapters.length + 1));
                setField('chapters', [...draft.chapters, next]);
                setChapterId(next.id);
                renameChapter(next);
              }}
            >
              ＋ 新增章節
            </button>
            <ul className="script-editor__chapters">
              {draft.chapters.map((item) => (
                <li key={item.id}>
                  {editingChapterId === item.id ? (
                    <input
                      ref={chapterNameInput}
                      className="script-editor__chapter-name"
                      aria-label="章節名稱"
                      value={item.name}
                      onChange={event => updateEntry('chapters', item.id, { name: event.target.value })}
                      onBlur={() => {
                        if (!item.name.trim()) updateEntry('chapters', item.id, { name: chapterName(draft.chapters.indexOf(item) + 1) });
                        setEditingChapterId(null);
                      }}
                      onKeyDown={event => {
                        // Safari 選字的 Enter 不算 isComposing，要另外看 keyCode 229
                        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                        if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
                        if (event.key === 'Escape') {
                          updateEntry('chapters', item.id, { name: originalChapterName.current });
                          setEditingChapterId(null);
                        }
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      aria-pressed={item.id === chapter.id}
                      title="雙擊重新命名章節"
                      onClick={() => setChapterId(item.id)}
                      onDoubleClick={() => renameChapter(item)}
                      onKeyDown={event => { if (event.key === 'F2') { event.preventDefault(); renameChapter(item); } }}
                    >
                      {item.name || '未命名章節'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </aside>
          <section className="script-editor__main" aria-label="編輯劇本">
            <div className="script-editor__title">
              <label className="script-editor__required-title">
                <span className="script-editor__sr-only">劇本標題（必填）</span>
                <span className="script-editor__title-marker" aria-hidden="true">
                  <span className="script-editor__title-measure">{draft.title || '請輸入劇本標題'}</span>
                  <span className="script-editor__required-mark">＊</span>
                </span>
              <input
                aria-label="劇本標題"
                aria-required="true"
                aria-invalid={Boolean(requiredErrors.title)}
                aria-describedby={requiredErrors.title ? 'script-required-message' : undefined}
                placeholder="請輸入劇本標題"
                maxLength={20}
                value={draft.title}
                onChange={(event) => setField('title', event.target.value)}
              />
              </label>
              <select
                aria-label="規則系統"
                value={draft.rule}
                onChange={(event) => setField('rule', event.target.value)}
              >
                <option>CoC 7e</option>
                <option disabled>CoC 6e</option>
                <option disabled>CoC 5e</option>
              </select>
              <button type="button" aria-expanded={showTags} onClick={() => setShowTags(!showTags)}>
                標籤
              </button>
            </div>
            {showTags && (
              <label>
                標籤
                <input
                  placeholder="以逗號分隔，最多五個"
                  value={draft.tags}
                  onChange={(event) => setField('tags', event.target.value)}
                />
              </label>
            )}
            <div className="script-editor__section-header">
              <div className="script-editor__tabs" aria-label="編輯區域">
              {tabs.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={item === tab}
                  onClick={() => setTab(item)}
                >
                  {item}
                </button>
              ))}
              </div>
              <div className="script-editor__timestamps" aria-label="劇本時間紀錄（台灣時間）">
                <span>建立時間：<time dateTime={times.createdAt || undefined}>{formatScriptTime(times.createdAt)}</time></span>
                <span>最後編輯：<time dateTime={times.updatedAt || undefined}>{formatScriptTime(times.updatedAt)}</time></span>
              </div>
            </div>
            <div className="script-editor__panel script-editor__workspace">
              {tab === '劇本文本' ? (
                <>
                  <div className="script-editor__toolbar" aria-label="插入 Markdown 語法">
                    <select
                      aria-label="文字樣式"
                      value=""
                      onChange={(event) => insert(event.target.value)}
                    >
                      <option value="">正文</option>
                      <option value="## ">標題</option>
                      <option value="### ">副標題</option>
                    </select>
                    <div className="script-editor__tools">
                      <button
                        type="button"
                        title="粗體"
                        aria-label="粗體"
                        onClick={() => insert('**', '**')}
                      >
                        <strong>B</strong>
                      </button>
                      <button
                        type="button"
                        title="斜體"
                        aria-label="斜體"
                        onClick={() => insert('*', '*')}
                      >
                        <em>I</em>
                      </button>
                    </div>
                    <div className="script-editor__tools">
                      <button
                        type="button"
                        title="項目清單"
                        aria-label="項目清單"
                        onClick={() => insert('- ')}
                      >
                        ☷
                      </button>
                      <button
                        type="button"
                        title="編號清單"
                        aria-label="編號清單"
                        onClick={() => insert('1. ')}
                      >
                        ≡
                      </button>
                      <button
                        type="button"
                        title="引用"
                        aria-label="引用"
                        onClick={() => insert('> ')}
                      >
                        ❝
                      </button>
                    </div>
                    <div className="script-editor__tools">
                      <button type="button" onClick={() => insert('[', '](https://)')}>
                        連結
                      </button>
                      <button type="button" onClick={() => insert('![', '](https://)')}>
                        圖片
                      </button>
                      <button
                        type="button"
                        onClick={() => insert('\n| 欄位一 | 欄位二 |\n| --- | --- |\n|  |  |\n')}
                      >
                        表格
                      </button>
                    </div>
                  </div>
                  <div className="script-editor__body">
                    <textarea
                      ref={text}
                      aria-label="劇本文本"
                      value={chapter.notes}
                      onChange={(event) =>
                        updateEntry('chapters', chapter.id, { notes: event.target.value })
                      }
                    />
                    {!chapter.notes && (
                      <div className="script-editor__empty" aria-hidden="true">
                        <span>▤</span>
                        <p>開始編寫你的劇本吧！</p>
                        <small>可插入 Markdown 連結、圖片與表格</small>
                      </div>
                    )}
                  </div>
                </>
              ) : tab === '場景設定' ? (
                <ScriptSceneManager
                  key={chapter.id}
                  openingSceneId={openingSceneId}
                  invalid={Boolean(requiredErrors.scenes)}
                  scenes={draft.scenes.filter(scene => scene.chapterId === chapter.id)}
                  onChange={(update) => setDraft((current) => ({
                    ...current, scenes: [
                      ...current.scenes.filter(scene => scene.chapterId !== chapter.id),
                      ...update(current.scenes.filter(scene => scene.chapterId === chapter.id))
                        .map(scene => ({ ...scene, chapterId: chapter.id })),
                    ],
                  }))}
                  onBusyChange={imageBusyChanged}
                />
              ) : (
                <ScriptNpcManager
                  npcs={draft.npcs}
                  onChange={(update) => setDraft((current) => ({
                    ...current, npcs: update(current.npcs),
                  }))}
                  onBusyChange={imageBusyChanged}
                />
              )}
            </div>
          </section>
          <aside className="script-editor__info">
            <section className="script-editor__panel">
              <h2>劇本資訊</h2>
              <label>
                劇本類型
                <select
                  value={draft.category}
                  onChange={(event) => setField('category', event.target.value)}
                >
                  <option>調查劇本</option>
                  <option>冒險劇本</option>
                  <option>其他</option>
                </select>
              </label>
              <div className="script-editor__range">
                <span>預估遊玩時間（小時）</span>
                <details>
                  <summary>
                    {draft.durationMin && draft.durationMax
                      ? `${draft.durationMin}–${draft.durationMax} 小時`
                      : '未設定'}
                  </summary>
                  <fieldset aria-label="預估遊玩時間（小時）">
                    <input
                      type="number"
                      min={1}
                      max={24}
                      aria-label="最少小時"
                      value={draft.durationMin}
                      onChange={(event) => setField('durationMin', event.target.value)}
                    />
                    <span>–</span>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      aria-label="最多小時"
                      value={draft.durationMax}
                      onChange={(event) => setField('durationMax', event.target.value)}
                    />
                  </fieldset>
                </details>
              </div>
              <div className="script-editor__range">
                <span>適用人數</span>
                <details>
                  <summary>
                    {draft.playerMin && draft.playerMax
                      ? `${draft.playerMin}–${draft.playerMax} 人`
                      : '未設定'}
                  </summary>
                  <fieldset aria-label="適用人數">
                    <input
                      type="number"
                      min={1}
                      max={10}
                      aria-label="最少人數"
                      value={draft.playerMin}
                      onChange={(event) => setField('playerMin', event.target.value)}
                    />
                    <span>–</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      aria-label="最多人數"
                      value={draft.playerMax}
                      onChange={(event) => setField('playerMax', event.target.value)}
                    />
                  </fieldset>
                </details>
              </div>
            </section>
            <section className="script-editor__panel">
              <h2>劇本簡介 <span className="script-editor__required-mark" aria-hidden="true">＊</span></h2>
              <textarea
                aria-label="劇本簡介"
                aria-required="true"
                aria-invalid={Boolean(requiredErrors.synopsis)}
                aria-describedby={requiredErrors.synopsis ? 'script-required-message' : undefined}
                placeholder="請簡短介紹這個劇本…"
                maxLength={500}
                value={draft.synopsis}
                onChange={(event) => setField('synopsis', event.target.value)}
              />
              <h2>封面圖片 <span className="script-editor__required-mark" aria-hidden="true">＊</span></h2>
              <button
                type="button"
                className="script-editor__cover"
                aria-invalid={Boolean(requiredErrors.cover)}
                aria-describedby={requiredErrors.cover ? 'script-required-message' : undefined}
                onClick={() => coverInput.current?.click()}
              >
                {draft.cover ? (
                  <img src={draft.cover} alt="劇本封面，點擊更換" />
                ) : (
                  '＋ 上傳封面（建議 16:9）'
                )}
              </button>
              <input
                ref={coverInput}
                hidden
                type="file"
                accept="image/png,image/jpeg"
                onChange={uploadCover}
              />
              {draft.cover && (
                <button type="button" onClick={() => setField('cover', '')}>
                  移除封面
                </button>
              )}
            </section>
          </aside>
          <footer className="script-editor__actions">
            <span id="script-required-message" role="status" data-error={message === '請填寫必填項目'}>{message}</span>
            {isRoomEdit ? (
              <>
                <button type="button" disabled={saving} onClick={cancelRoomEdit}>
                  取消
                </button>
                <button
                  className="script-editor__primary"
                  type="button"
                  disabled={pendingImages > 0}
                  onClick={() => save(false)}
                >
                  儲存
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="script-editor__delete"
                  disabled={pendingImages > 0}
                  aria-label="刪除劇本"
                  title="刪除劇本"
                  onClick={() => {
                    setDeleteError('');
                    setIsDeleteConfirmOpen(true);
                  }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="22"
                    height="22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6" />
                  </svg>
                </button>
                <button type="button" disabled={pendingImages > 0} onClick={() => save(false)}>
                  儲存草稿
                </button>
                <button className="script-editor__primary" type="button" disabled={pendingImages > 0} onClick={() => save(true)}>
                  發布劇本
                </button>
              </>
            )}
          </footer>
        </div>
      </main>
    </>
  );
}

import ConfirmDialog from '../components/ConfirmDialog';
import { createScriptShare } from '../data/scriptTransfer';
import ScriptImportLinkDialog from '../features/scripts/ScriptImportLinkDialog';
import ScriptShareDialog from '../features/scripts/ScriptShareDialog';
import { useScriptApi, loadApiCards, loadApiFavorites, saveApiFavorite, deleteApiScript } from '../data/scriptApi';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import TopNav from '../components/TopNav';
import { useFitToScreen } from '../components/useFitToScreen';
import { getScriptCards, sortScriptCards, type ScriptLibrarySort, type ScriptLibraryStatus } from '../data/scriptLibrary';
import { isTeamPreview } from '../features/team-preview/previewMode';

// 測試網站預覽模式用假資料，導入與分享用不了；告訴測試者怎麼回到真的網站（只在測試網站分支）
const NO_API_NOTICE = isTeamPreview
  ? '目前是預覽模式（假資料），導入與分享無法使用；請按畫面最下方的「離開預覽」。'
  : '導入與分享需使用 API 模式。';

const labels: Record<Exclude<ScriptLibraryStatus, 'published'>, string> = {
  'in-progress': '進行中',
  draft: '草稿',
  completed: '已完成',
};
const statuses = Object.keys(labels) as Exclude<ScriptLibraryStatus, 'published'>[];
const pageSize = 4;
const favoritesKey = 'takoyaki.script-library.favorites';

function loadFavorites(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(favoritesKey) ?? '[]');
    return Array.isArray(saved)
      ? saved.filter((value): value is string => typeof value === 'string')
      : [];
  } catch {
    return [];
  }
}

export function ScriptLibraryPage() {
  const location = useLocation();
  const fitRef = useFitToScreen<HTMLDivElement>();
  const [loading, setLoading] = useState(useScriptApi);
  const [library, setLibrary] = useState<{ cards: ReturnType<typeof getScriptCards>; error: string }>(() => {
    if (useScriptApi) return { cards: [], error: "" };
    try {
      return { cards: getScriptCards(), error: '' };
    } catch {
      return { cards: [], error: '無法讀取本機劇本庫，請保留瀏覽器資料並聯絡開發人員。' };
    }
  });
  useEffect(() => {
    if (!useScriptApi) return;
    const controller = new AbortController();
    Promise.all([loadApiCards(controller.signal), loadApiFavorites(controller.signal)]).then(([cards, favoriteIds]) => {
      if (!controller.signal.aborted) { setLibrary({ cards, error: '' }); setFavorites(favoriteIds); setSortFavorites(favoriteIds); setLoading(false); }
    }).catch(error => {
      if (!controller.signal.aborted) { setLibrary({ cards: [], error: error instanceof Error ? error.message : '讀取劇本失敗' }); setLoading(false); }
    });
    return () => controller.abort();
  }, []);
  const scripts = library.cards;
  const rules = [...new Set(scripts.map((script) => script.rule))];
  const tags = [...new Set(scripts.flatMap((script) => script.tags))];
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Exclude<ScriptLibraryStatus, 'published'> | 'favorites' | ''>('');
  const [rule, setRule] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [list, setList] = useState(false);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<ScriptLibrarySort>('updated');
  const [favorites, setFavorites] = useState<string[]>(() => useScriptApi ? [] : loadFavorites());
  const [sortFavorites, setSortFavorites] = useState(() => favorites);
  const favoriteRequests = useRef(new Set<string>());
  const [pendingFavorites, setPendingFavorites] = useState<string[]>([]);
  const tagFilter = useRef<HTMLDetailsElement>(null);
  const [favoritesError, setFavoritesError] = useState('');
  const [isSelecting, setIsSelecting] = useState(false);
  const [share, setShare] = useState<{ token: string; titles: string[] } | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const transferPending = useRef(false);
  const [isImporting, setIsImporting] = useState(false);
  const importButton = useRef<HTMLButtonElement>(null);
  const [transferError, setTransferError] = useState('');
  const [transferMessage, setTransferMessage] = useState(() => {
    const count = (location.state as { scriptImportCount?: unknown } | null)?.scriptImportCount;
    return typeof count === 'number' && Number.isInteger(count) && count > 0 ? `已加入 ${count} 份分享劇本，狀態為草稿。` : '';
  });
  async function runTransfer(action: () => Promise<void>) {
    if (transferPending.current) return;
    transferPending.current = true; setIsTransferring(true); setTransferError(''); setTransferMessage('');
    try { await action(); }
    catch (reason) { setTransferError(reason instanceof Error ? reason.message : '劇本操作失敗，請重試。'); }
    finally { transferPending.current = false; setIsTransferring(false); }
  }
  async function receiveImport(count: number) {
    setTransferError('');
    setTransferMessage(`已導入 ${count} 份新草稿，原劇本未被覆寫。`);
    try { const cards = await loadApiCards(); setLibrary({ cards, error: '' }); }
    catch { setTransferMessage(`已導入 ${count} 份新草稿，請重新整理以更新清單。`); }
  }
  const selectionButton = useRef<HTMLButtonElement>(null);
  const shareButton = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  async function deleteSelected() {
    if (transferPending.current) return;
    transferPending.current = true; setIsTransferring(true); setDeleteError('');
    setTransferError(''); setTransferMessage('');
    const removed: string[] = [];
    const failed: string[] = [];
    for (const id of selectedIds) {
      try { await deleteApiScript(id); removed.push(id); }
      catch (reason) { failed.push(reason instanceof Error ? reason.message : '刪除失敗'); }
    }
    setLibrary(current => ({ ...current, cards: current.cards.filter(card => !removed.includes(card.id)) }));
    setSelectedIds(current => current.filter(id => !removed.includes(id)));
    setFavorites(current => current.filter(id => !removed.includes(id)));
    setSortFavorites(current => current.filter(id => !removed.includes(id)));
    setTransferMessage(`已刪除 ${removed.length} 份劇本。`);
    if (failed.length) setDeleteError(`已刪除 ${removed.length} 份，另有 ${failed.length} 份未刪除：${failed[0]}。可重試剩餘項目。`);
    else { setConfirmDelete(false); window.requestAnimationFrame(() => deleteButton.current?.focus()); }
    transferPending.current = false; setIsTransferring(false);
  }
  function toggleSelection(id: string) {
    if (transferPending.current) return;
    setSelectedIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  }
  function finishSelection() {
    setIsSelecting(false);
    setSelectedIds([]);
    window.requestAnimationFrame(() => selectionButton.current?.focus());
  }

  useEffect(() => {
    if (!isSelecting) return;
    const onEscape = (event: KeyboardEvent) => {
      if (transferPending.current || event.key !== 'Escape' || document.querySelector('[aria-modal="true"]')) return;
      setIsSelecting(false);
      setSelectedIds([]);
      window.requestAnimationFrame(() => selectionButton.current?.focus());
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [isSelecting]);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !tagFilter.current?.contains(event.target)) {
        tagFilter.current?.removeAttribute('open');
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && tagFilter.current?.open) {
        tagFilter.current.removeAttribute('open');
        tagFilter.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  useEffect(() => {
    try {
      if (useScriptApi) return;
      localStorage.setItem(favoritesKey, JSON.stringify(favorites));
      setFavoritesError('');
    } catch {
      setFavoritesError('收藏暫時無法保存，重新整理後可能不會保留。');
    }
  }, [favorites]);
  async function toggleFavorite(id: string) {
    if (favoriteRequests.current.has(id)) return;
    const wasFavorite = favorites.includes(id);
    const nextFavorite = !wasFavorite;
    const setMembership = (enabled: boolean) => setFavorites(current =>
      enabled ? [...new Set([...current, id])] : current.filter(value => value !== id));
    setMembership(nextFavorite);
    if (!useScriptApi) return;
    favoriteRequests.current.add(id);
    setPendingFavorites(current => [...current, id]);
    setFavoritesError('');
    try { await saveApiFavorite(id, nextFavorite); }
    catch (reason) {
      setMembership(wasFavorite);
      setFavoritesError(reason instanceof Error ? reason.message : '收藏儲存失敗，已復原。');
    } finally {
      favoriteRequests.current.delete(id);
      setPendingFavorites(current => current.filter(value => value !== id));
    }
  }
  const navigate = useNavigate();

  const filtered = sortScriptCards(scripts.filter((script) => {
    const searchable = [script.title, script.rule, ...script.tags].join(' ').toLowerCase();
    return (
      searchable.includes(query.trim().toLowerCase()) &&
      (!status || (status === 'favorites' ? favorites.includes(script.id) : script.status === status)) &&
      (!rule || script.rule === rule) &&
      selectedTags.every((tag) => script.tags.includes(tag))
    );
  }), sort, sortFavorites);
  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, lastPage);

  const notice = transferError || library.error || favoritesError ||
    (isTransferring ? '正在處理劇本與圖片，請稍候…' : loading ? '載入劇本中…' :
      transferMessage || (isSelecting ? '可跨頁選取；每次最多分享 20 份，分享內容包含圖片。' :
        !useScriptApi ? NO_API_NOTICE : filtered.length === 0 ? '找不到符合條件的劇本。' : ''));
  const isNoticeError = Boolean(transferError || library.error || favoritesError);

  return (
    <div ref={fitRef} className="figma-layout script-library-page">
      <TopNav current="scripts" />
      <main className="script-layout">
        <div className="script-top">
          <div>
            <h1>劇本庫管理</h1>
            <p>管理你的劇本、建立新劇本，或從範本快速開始。</p>
          </div>
          <div className="script-tools">
            <input
              type="search"
              aria-label="搜尋劇本"
              placeholder="搜尋劇本名稱、標籤或規則"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
            <button
              type="button"
              aria-label="卡片檢視"
              aria-pressed={!list}
              onClick={() => setList(false)}
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M3 3h18v18H3zM12 3v18M3 12h18" /></svg>
            </button>
            <button
              type="button"
              aria-label="清單檢視"
              aria-pressed={list}
              onClick={() => setList(true)}
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M9 5h12M9 12h12M9 19h12M3 5h2M3 12h2M3 19h2" /></svg>
            </button>
          </div>
        </div>

        <div className="script-library-controls">
        <div className="script-filters">
          <button
            type="button"
            aria-pressed={!status}
            onClick={() => {
              setStatus('');
              setPage(1);
            }}
          >
            全部 ({scripts.length})
          </button>
          {statuses.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              onClick={() => {
                setStatus(value);
                setPage(1);
              }}
            >
              {labels[value]} ({scripts.filter((script) => script.status === value).length})
            </button>
          ))}
          <button
            type="button"
            aria-pressed={status === 'favorites'}
            onClick={() => {
              setStatus('favorites');
              setPage(1);
            }}
          >
            我的最愛 ({scripts.filter((script) => favorites.includes(script.id)).length})
          </button>
          <span className="script-rule-filter">
          <select
            aria-label="規則系統"
            value={rule}
            onChange={(event) => {
              setRule(event.target.value);
              setPage(1);
            }}
          >
            <option value="">規則系統</option>
            {rules.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          </span>
          <details ref={tagFilter} className="script-tag-filter">
            <summary>標籤{selectedTags.length > 0 ? `（${selectedTags.length}）` : ''}</summary>
            <div className="script-tag-filter__options" role="group" aria-label="標籤篩選（可多選）">
              <p>同時包含所有已選標籤</p>
              {tags.map((value) => (
                <label key={value}>
                  <input
                    type="checkbox"
                    checked={selectedTags.includes(value)}
                    onChange={() => {
                      setSelectedTags((current) =>
                        current.includes(value)
                          ? current.filter((tag) => tag !== value)
                          : [...current, value],
                      );
                      setPage(1);
                    }}
                  />
                  {value}
                </label>
              ))}
              <button
                type="button"
                disabled={selectedTags.length === 0}
                onClick={() => {
                  setSelectedTags([]);
                  setPage(1);
                }}
              >
                清除標籤
              </button>
            </div>
          </details>

        </div>
        <div className="script-library-actions" role="group" aria-label="劇本操作">
          {isSelecting ? <>
            <span className="script-library-actions__count" role="status">已選取 {selectedIds.length} 份</span>
            <button ref={shareButton} type="button" disabled={!useScriptApi || isTransferring || selectedIds.length === 0 || selectedIds.length > 20} onClick={() => void runTransfer(async () => setShare(await createScriptShare(selectedIds)))}>分享連結</button>
            <button ref={deleteButton} type="button" disabled={!useScriptApi || isTransferring || selectedIds.length === 0} onClick={() => { setDeleteError(''); setConfirmDelete(true); }}>刪除</button>
            <button type="button" className="script-library-actions__primary" disabled={isTransferring} onClick={finishSelection}>完成</button>
          </> : <>
            <button ref={selectionButton} type="button" disabled={loading || scripts.length === 0} onClick={() => { setTransferMessage(''); setTransferError(''); setIsSelecting(true); }}>選取</button>
            <button ref={importButton} type="button" disabled={!useScriptApi || isTransferring} onClick={() => setIsImporting(true)}>導入</button>
            <button type="button" className="script-library-actions__primary" onClick={() => navigate('/scripts/new')}>新增</button>
          </>}
        </div>
        </div>

        <div className="script-sort-row script-sort-row--status">
          <div className="script-library-notice"><p role={isNoticeError ? 'alert' : 'status'} aria-atomic="true" title={notice}>{notice}</p></div>
          <label className="script-sort">
            排序
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value as ScriptLibrarySort);
                setPage(1);
              }}
            >
              <option value="updated">編輯時間</option>
              <option value="created">劇本建立時間</option>
            </select>
          </label>
        </div>

        <div className={list ? 'script-grid script-list' : 'script-grid'}>
          {filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((script) => (
            <article
              className={`script-card${isSelecting ? ' script-card--selecting' : ''}${selectedIds.includes(script.id) ? ' script-card--selected' : ''}`}
              key={script.id}
              onClick={(event) => {
                if (isSelecting) {
                  if (event.target instanceof Element && event.target.closest('input')) return;
                  toggleSelection(script.id);
                  return;
                }
                if (event.target instanceof Element &&
                  event.target.closest('a, button, input, select, textarea')) return;
                void navigate(`/scripts/${encodeURIComponent(script.id)}/edit`);
              }}
            >
              {isSelecting && <label className="script-card__selection" onClick={event => event.stopPropagation()}>
                <input type="checkbox" disabled={isTransferring} checked={selectedIds.includes(script.id)} onChange={() => toggleSelection(script.id)} aria-label={`選取「${script.title}」`} />
              </label>}
              <div className="script-cover">
                {script.coverUrl ? (
                  <img src={script.coverUrl} alt="" />
                ) : (
                  <div className="script-cover__placeholder" aria-label="尚未上傳封面">▤</div>
                )}
                {script.status !== 'published' && (
                  <span className={`script-badge ${script.status}`}>{labels[script.status]}</span>
                )}
              </div>
              <div className="script-card-body">
                <div className="script-card-heading">
                  <h2>
                    {isSelecting ? <span>{script.title}</span> : <Link to={`/scripts/${encodeURIComponent(script.id)}/edit`}>
                      {script.title}
                    </Link>}
                  </h2>
                  <button
                    type="button"
                    aria-label={`收藏「${script.title}」`}
                    aria-pressed={favorites.includes(script.id)}
                    disabled={isSelecting || pendingFavorites.includes(script.id)}
                    onClick={(event) => {
                      event.stopPropagation();
                      void toggleFavorite(script.id);
                    }}
                  >
                    {favorites.includes(script.id) ? '★' : '☆'}
                  </button>
                </div>
                <p>
                  {script.rule} ｜ {script.players} 人 ｜ {script.scenes} 場景
                </p>
                <ul>
                  {script.tags.map((value) => (
                    <li key={value}>{value}</li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>

        {lastPage > 1 && (
          <nav className="script-pagination" aria-label="劇本分頁">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setPage(currentPage - 1)}
              aria-label="上一頁"
            >
              ←
            </button>
            {Array.from({ length: lastPage }, (_, index) => index + 1).map((value) => (
              <button
                key={value}
                type="button"
                aria-current={value === currentPage ? 'page' : undefined}
                onClick={() => setPage(value)}
              >
                {value}
              </button>
            ))}
            <button
              type="button"
              disabled={currentPage === lastPage}
              onClick={() => setPage(currentPage + 1)}
              aria-label="下一頁"
            >
              →
            </button>
          </nav>
        )}
      </main>
      {confirmDelete && <ConfirmDialog title={`確定刪除選取的 ${selectedIds.length} 份劇本？`} confirmLabel="確定刪除" busy={isTransferring} busyLabel="刪除中…" error={deleteError} onConfirm={() => void deleteSelected()} onCancel={() => { if (transferPending.current) return; setConfirmDelete(false); window.requestAnimationFrame(() => deleteButton.current?.focus()); }}>刪除後將無法從劇本庫復原，請確認選取的劇本。</ConfirmDialog>}
      {isImporting && <ScriptImportLinkDialog onImported={receiveImport} onClose={() => { setIsImporting(false); window.requestAnimationFrame(() => importButton.current?.focus()); }} />}
      {share && <ScriptShareDialog share={share} onClose={() => { setShare(null); window.requestAnimationFrame(() => shareButton.current?.focus()); }} />}
    </div>
  );
}

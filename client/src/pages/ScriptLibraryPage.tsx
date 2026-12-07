import { useScriptApi, loadApiCards, loadApiFavorites, saveApiFavorite } from '../data/scriptApi';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import TopNav from '../components/TopNav';
import { getScriptCards, sortScriptCards, type ScriptLibrarySort, type ScriptLibraryStatus } from '../data/scriptLibrary';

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

  return (
    <div className="figma-layout">
      <TopNav current="scripts" />
      <main className="script-layout">
        <div className="script-top">
          <div>
            <h1>▤ 劇本庫管理</h1>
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
              ⊞
            </button>
            <button
              type="button"
              aria-label="清單檢視"
              aria-pressed={list}
              onClick={() => setList(true)}
            >
              ☷
            </button>
          </div>
        </div>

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
          <div className="script-create script-create--inline">
            <button type="button" onClick={() => navigate('/scripts/new')}>
              ＋ 建立新劇本
            </button>
          </div>
        </div>

        <div className="script-sort-row">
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

        {loading && <p role="status">載入劇本中…</p>}
        {library.error && <p role="alert">{library.error}</p>}
        {favoritesError && <p role="status">{favoritesError}</p>}
        {!loading && !library.error && filtered.length === 0 && <p role="status">找不到符合條件的劇本。</p>}
        <div className={list ? 'script-grid script-list' : 'script-grid'}>
          {filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((script) => (
            <article
              className="script-card"
              key={script.id}
              onClick={(event) => {
                if (event.target instanceof Element &&
                  event.target.closest('a, button, input, select, textarea')) return;
                void navigate(`/scripts/${encodeURIComponent(script.id)}/edit`);
              }}
            >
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
                    <Link to={`/scripts/${encodeURIComponent(script.id)}/edit`}>
                      {script.title}
                    </Link>
                  </h2>
                  <button
                    type="button"
                    aria-label={`收藏「${script.title}」`}
                    aria-pressed={favorites.includes(script.id)}
                    disabled={pendingFavorites.includes(script.id)}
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
    </div>
  );
}

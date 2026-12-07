import { deriveSheet, type CharacterDetail, type CharacterListItem } from '@takoyaki/shared';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useBlocker } from 'react-router';
import {
  CharacterSaveError,
  createCharacterCard,
  deleteCharacter,
  getCharacter,
  listCharacterSummaries,
  updateCharacterCard,
  uploadCharacterPortrait,
} from '../../data/characters';
import notebookImage from '../../assets/notebook.webp';
import { blankDraft, toDraft, toInput, type Draft, type UpdateDraft } from './draft';
import IdentityTab from './IdentityTab';
import { matchesSearch, pageCount } from './roster';
import RosterTab from './RosterTab';
import SkillsTab from './SkillsTab';
import StatsTab from './StatsTab';
import { BackgroundTab, EquipmentTab, RecordTab } from './StoryTabs';
import ConfirmDialog from '../../components/ConfirmDialog';
import TopNav from '../../components/TopNav';
import NotebookDice from '../room-lobby/pl/NotebookDice';
import { DICE_SIDE } from '../room-lobby/pl/notebookDiceLayout';
import './CharactersPage.css';

// 我的角色卡＋角色卡編輯器（character-card / character-sheet）。
// 筆記本以 1929×1054 的固定尺寸排版，再依視窗大小整體縮放。

const STAGE_WIDTH = 1929;
const STAGE_HEIGHT = 1054;

const TABS = [
  { id: 'roster', label: '調查員' },
  { id: 'identity', label: '身分' },
  { id: 'stats', label: '數值' },
  { id: 'skills1', label: '技能一' },
  { id: 'skills2', label: '技能二' },
  { id: 'equipment', label: '裝備' },
  { id: 'background', label: '背景' },
  { id: 'record', label: '紀錄' },
] as const;
type TabId = (typeof TABS)[number]['id'];

// 不自動存檔：只有按「確定新增／確定修改」才存。
type SaveState = 'idle' | 'saving' | 'error';

/** 列表只需要摘要欄位。 */
function toListItem(character: CharacterDetail): CharacterListItem {
  const { id, name, occupation, portraitUrl, tags, updatedAt } = character;
  return { id, name, occupation, portraitUrl, tags, updatedAt };
}

/**
 * 筆記本的縮放比例。外框（.characters__fit）用 flex 撐滿導覽列與標題列以外的剩餘空間，
 * 這裡只量外框本身的內容大小；上方高度改變（字型載入、換行、加導覽列）時外框跟著變，
 * ResizeObserver 會自動重算，頁面不會多出捲動。
 */
function useStageScale(hasDice: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const style = getComputedStyle(element);
      const width =
        element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const height =
        element.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      // 右側有骰子時（#65）：筆記本＋骰子整排的寬度 = (STAGE_WIDTH - tuck) × scale + extra，
      // 和大廳建立新角色彈窗的算法相同。
      const byWidth = hasDice
        ? (width - DICE_SIDE.extra) / (STAGE_WIDTH - DICE_SIDE.tuck)
        : width / STAGE_WIDTH;
      setScale(Math.max(0.2, Math.min(byWidth, height / STAGE_HEIGHT)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasDice]);

  return { ref, scale };
}

export default function CharactersPage() {
  const [characters, setCharacters] = useState<CharacterListItem[] | null>(null);
  const [loadError, setLoadError] = useState('');
  // 點拍立得讀整張卡失敗時的訊息（顯示在總覽右上角）
  const [openError, setOpenError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [tab, setTab] = useState<TabId>('roster');
  const [query, setQuery] = useState('');
  const [rosterPage, setRosterPage] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState('');
  // 存檔回 409（在別處被改過）時伺服器附的最新版，按「重新載入」時使用
  const [conflict, setConflict] = useState<CharacterDetail | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [confirmingEdit, setConfirmingEdit] = useState(false);
  // 有沒有還沒按確定的修改。
  const [dirty, setDirty] = useState(false);
  // 「確定離開？」確認框（返回鍵、調查員分頁）；導覽列連結被擋下時看 blocker.state。
  const [leaving, setLeaving] = useState<'roster' | null>(null);
  // 總覽以外的分頁在筆記本右側放擲骰工具（#65，沿用 #53 的創角骰子）。
  const hasDice = tab !== 'roster' && draft !== null;
  const { ref: fitRef, scale } = useStageScale(hasDice);

  const draftRef = useRef<Draft | null>(null);
  draftRef.current = draft;
  // 打開角色時讀到的 updatedAt；確定修改時一起送出，伺服器用來判斷有沒有在別處被改過
  const baseUpdatedAtRef = useRef('');
  // 連點不同角色時，只採用最後一次讀到的
  const openRequestRef = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    listCharacterSummaries(controller.signal)
      .then(setCharacters)
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setLoadError(error instanceof Error ? error.message : '讀取角色失敗');
      });
    return () => controller.abort();
  }, []);

  const update: UpdateDraft = useCallback((recipe) => {
    setDirty(true);
    setDraft((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      recipe(next);
      return next;
    });
  }, []);

  /** 列表放進（或更新）這個角色，排到最前面（最後編輯的在前）。 */
  const upsertListItem = (character: CharacterDetail) => {
    const item = toListItem(character);
    setCharacters((list) => (list ? [item, ...list.filter((x) => x.id !== item.id)] : list));
  };

  /**
   * 存檔目前的草稿，回傳結果：saved 成功、conflict 在別處被改過（409）、failed 其他失敗。
   * 新角色用 POST 建立、原有角色用 PUT 帶 updatedAt；整張卡存好後，有新選的肖像才上傳。
   */
  const persist = async (): Promise<'saved' | 'conflict' | 'failed'> => {
    const current = draftRef.current;
    if (!current) return 'saved';
    setSaveState('saving');
    setSaveError('');
    setConflict(null);
    let isCardSaved = false;
    try {
      let saved = current.id
        ? await updateCharacterCard(current.id, toInput(current), baseUpdatedAtRef.current)
        : await createCharacterCard(toInput(current));
      isCardSaved = true;
      baseUpdatedAtRef.current = saved.updatedAt;
      upsertListItem(saved);
      // 肖像上傳失敗時，再按一次確定要改成修改這張已經建立的卡
      setDraft((d) => (d ? { ...d, id: saved.id } : d));

      if (current.portraitImage) {
        saved = await uploadCharacterPortrait(saved.id, current.portraitImage);
        baseUpdatedAtRef.current = saved.updatedAt;
        upsertListItem(saved);
      }
      setDraft(toDraft(saved));
      setDirty(false);
      setSaveState('idle');
      return 'saved';
    } catch (error) {
      const message = error instanceof Error ? error.message : '存檔失敗';
      if (error instanceof CharacterSaveError && error.status === 409) {
        setConflict(error.latest ?? null);
        setSaveError('角色卡已在別處更新');
      } else {
        setSaveError(isCardSaved ? `角色已存檔，但肖像上傳失敗：${message}` : message);
      }
      setSaveState('error');
      return error instanceof CharacterSaveError && error.status === 409 ? 'conflict' : 'failed';
    }
  };

  const open = (character: CharacterDetail, nextTab: TabId = 'identity') => {
    baseUpdatedAtRef.current = character.updatedAt;
    setSaveState('idle');
    setSaveError('');
    setConflict(null);
    setDirty(false);
    setDraft(toDraft(character));
    setTab(nextTab);
  };

  /** 點拍立得：讀整張卡再打開。 */
  const pick = async (id: string) => {
    const request = ++openRequestRef.current;
    setOpenError('');
    try {
      const character = await getCharacter(id);
      if (request === openRequestRef.current) open(character);
    } catch (error) {
      if (request === openRequestRef.current)
        setOpenError(error instanceof Error ? error.message : '讀取角色失敗');
    }
  };

  /** 「新增調查員」：只打開空白的編輯器，按確定新增才建立。 */
  const create = () => {
    openRequestRef.current += 1;
    baseUpdatedAtRef.current = '';
    setOpenError('');
    setQuery('');
    setRosterPage(0);
    setSaveState('idle');
    setSaveError('');
    setConflict(null);
    setDirty(false);
    setDraft(blankDraft());
    setTab('identity');
  };

  /** 409 之後按「重新載入」：放棄修改，改讀最新版。 */
  const reload = async () => {
    const current = draftRef.current;
    if (!current?.id) return;
    try {
      const latest = conflict ?? (await getCharacter(current.id));
      upsertListItem(latest);
      open(latest, tab);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '讀取角色失敗');
    }
  };

  // 編輯分頁的右上角按鈕：新角色顯示「確定新增」、原有的角色顯示「確定修改」，
  // 按下後存檔並回到角色總覽。總覽時顯示「新增調查員」。
  const isEditing = tab !== 'roster' && draft !== null;
  const isCreating = isEditing && draft.id === '';
  const confirmEdit = async () => {
    const result = await persist();
    // 其他失敗時確認框留著顯示錯誤；在別處被改過時關掉，讓使用者在頁面上看到提示和「重新載入」
    if (result !== 'failed') setConfirmingEdit(false);
    if (result === 'saved') setTab('roster');
  };

  /** 右上角確定按鈕：新增直接存；原有角色有修改時先跳「確定修改？」，沒修改就直接回總覽。 */
  const onConfirmButton = () => {
    if (isCreating) void confirmEdit();
    else if (dirty) {
      setSaveState('idle');
      setSaveError('');
      setConfirmingEdit(true);
    } else setTab('roster');
  };

  // 沒按確定就要離開編輯分頁時，先跳「確定離開？」。
  // 返回鍵、調查員分頁走 backToRoster；導覽列連結、瀏覽器上一頁由 useBlocker 擋下。
  const needsConfirm = isEditing && (isCreating || dirty);
  const blocker = useBlocker(needsConfirm);

  /** 放棄這次編輯：新角色還沒存到伺服器，直接丟掉草稿；原有角色不保存修改。 */
  const discardEdits = () => {
    setDraft(null);
    setDirty(false);
    setSaveState('idle');
    setSaveError('');
    setConflict(null);
  };

  /** 回到角色總覽（返回鍵、調查員分頁）。 */
  const backToRoster = () => {
    if (needsConfirm) setLeaving('roster');
    else setTab('roster');
  };

  const confirmLeave = () => {
    discardEdits();
    if (blocker.state === 'blocked') blocker.proceed();
    else setTab('roster');
    setLeaving(null);
  };

  const cancelLeave = () => {
    if (blocker.state === 'blocked') blocker.reset();
    setLeaving(null);
  };

  const remove = async () => {
    if (!draft) return;
    setDeleteError('');
    try {
      // 新角色還沒存到伺服器，不用呼叫刪除
      if (draft.id) await deleteCharacter(draft.id);
      setCharacters((list) => list?.filter((item) => item.id !== draft.id) ?? list);
      discardEdits();
      setTab('roster');
      setConfirmingDelete(false);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : '刪除失敗');
    }
  };

  const derived = useMemo(
    () => (draft ? deriveSheet(draft.data, draft.occupation) : null),
    [draft],
  );
  const filtered = useMemo(
    () => (characters ?? []).filter((character) => matchesSearch(character, query)),
    [characters, query],
  );
  const safeRosterPage = Math.min(rosterPage, pageCount(filtered.length) - 1);

  const renderTab = () => {
    if (tab === 'roster' || !draft || !derived) {
      if (loadError) return <p className="sheet__page sheet__note">{loadError}</p>;
      if (!characters) return <p className="sheet__page sheet__note">讀取中…</p>;
      return (
        <RosterTab
          characters={filtered}
          selectedId={draft?.id ?? null}
          page={safeRosterPage}
          onPageChange={setRosterPage}
          onPick={(id) => void pick(id)}
          onCreate={create}
        />
      );
    }
    switch (tab) {
      case 'identity':
        return <IdentityTab draft={draft} update={update} />;
      case 'stats':
        return <StatsTab draft={draft} derived={derived} update={update} />;
      case 'skills1':
      case 'skills2':
        return <SkillsTab key={tab} page={tab} draft={draft} derived={derived} update={update} />;
      case 'equipment':
        return <EquipmentTab draft={draft} derived={derived} update={update} />;
      case 'background':
        return <BackgroundTab draft={draft} update={update} />;
      case 'record':
        return <RecordTab draft={draft} update={update} />;
    }
  };

  const subtitle =
    tab === 'roster' || !draft
      ? '— 請選擇調查員'
      : `— ${draft.name || '未命名調查員'}${draft.occupation ? `（${draft.occupation}）` : ''}`;

  return (
    <div className="characters-layout">
      <TopNav current="characters" onBack={isEditing ? backToRoster : undefined} />
      <main className="characters">
        <header className="characters__top">
          <h1 className="characters__title">
            調查員檔案夾 <small>{subtitle}</small>
          </h1>
          <div className="characters__actions">
            {tab === 'roster' && openError && (
              <span className="characters__save-state" role="alert">
                {openError}
              </span>
            )}
            {tab === 'roster' ? (
              <input
                type="search"
                className="characters__search"
                placeholder="搜尋角色名稱、職業或標籤"
                aria-label="搜尋調查員"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setRosterPage(0);
                }}
              />
            ) : (
              <span className="characters__save-state" role="status">
                {saveState === 'saving'
                  ? '存檔中…'
                  : saveState === 'error'
                    ? saveError
                    : dirty
                      ? '尚未儲存'
                      : ''}
              </span>
            )}
            {isEditing && conflict !== null && (
              <button type="button" className="characters__button" onClick={() => void reload()}>
                重新載入
              </button>
            )}
            {isEditing ? (
              <button
                type="button"
                className="characters__button characters__button--primary"
                onClick={onConfirmButton}
              >
                {isCreating ? '確定新增' : '確定修改'}
              </button>
            ) : (
              <button type="button" className="characters__button" onClick={create}>
                新增調查員
              </button>
            )}
            {/* 刪除的是正在編輯的角色，總覽沒有選定角色，所以只在編輯分頁顯示 */}
            {isEditing && (
              <button
                type="button"
                className="characters__button"
                onClick={() => {
                  setDeleteError('');
                  setConfirmingDelete(true);
                }}
              >
                刪除調查員
              </button>
            )}
          </div>
        </header>

        <div className="characters__fit" ref={fitRef}>
          <div
            className="characters__frame"
            // --stage-scale 給右側的骰子對齊筆記本下緣用（room-lobby/pl/NotebookDice.css）
            style={
              {
                width: STAGE_WIDTH * scale,
                height: STAGE_HEIGHT * scale,
                '--stage-scale': scale,
                // 筆記本＋骰子整排置中：外框往左挪「骰子超出外框寬度」的一半
                left: hasDice ? -(DICE_SIDE.extra - DICE_SIDE.tuck * scale) / 2 : 0,
              } as CSSProperties
            }
          >
            <div className="characters__stage" style={{ transform: `scale(${scale})` }}>
              <div className="notebook" style={{ backgroundImage: `url(${notebookImage})` }}>
                <div className="sheet" role="tabpanel" id={`characters-panel-${tab}`}>
                  {renderTab()}
                </div>
              </div>
              <nav className="notebook__tabs" role="tablist" aria-label="檔案分頁">
                {TABS.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    className="notebook__tab"
                    aria-selected={tab === id}
                    aria-controls={`characters-panel-${id}`}
                    disabled={id !== 'roster' && !draft}
                    onClick={() => (id === 'roster' ? backToRoster() : setTab(id))}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            </div>
            {hasDice && <NotebookDice derived={derived} />}
          </div>
        </div>

        {(leaving || blocker.state === 'blocked') && (
          <ConfirmDialog
            title="確定離開？"
            confirmLabel="確定離開"
            onConfirm={confirmLeave}
            onCancel={cancelLeave}
          >
            {isCreating
              ? '新增的調查員還沒按「確定新增」，離開後不會保存。'
              : '這次的修改還沒按「確定修改」，離開後不會保存。'}
          </ConfirmDialog>
        )}

        {confirmingEdit && draft && (
          <ConfirmDialog
            title="確定修改？"
            confirmLabel="確定修改"
            onConfirm={() => void confirmEdit()}
            onCancel={() => setConfirmingEdit(false)}
            busy={saveState === 'saving'}
            busyLabel="存檔中…"
            error={saveState === 'error' ? saveError || '存檔失敗，請再試一次。' : undefined}
          >
            「{draft.name || '未命名調查員'}」的修改會儲存，並回到角色總覽。
          </ConfirmDialog>
        )}

        {confirmingDelete && draft && (
          <ConfirmDialog
            title={`刪除「${draft.name || '未命名調查員'}」？`}
            confirmLabel="確定刪除"
            onConfirm={() => void remove()}
            onCancel={() => setConfirmingDelete(false)}
            error={deleteError || undefined}
          >
            這位調查員的所有資料都會刪除，無法復原。
          </ConfirmDialog>
        )}
      </main>
    </div>
  );
}

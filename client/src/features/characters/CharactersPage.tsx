import { deriveSheet, type Character } from '@takoyaki/shared';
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
  createCharacter,
  deleteCharacter,
  listMyCharacters,
  PortraitUploadError,
  saveCharacter,
  type MyCharacter,
} from '../../data/characters';
import handbookImage from '../../assets/investigator-handbook.webp';
import notebookImage from '../../assets/notebook.webp';
import {
  createBlankDraft,
  NEW_DRAFT_ID,
  toChanges,
  toDraft,
  type Draft,
  type UpdateDraft,
} from './draft';
import IdentityTab from './IdentityTab';
import {
  ROSTER_SORT_LABELS,
  matchesSearch,
  pageCount,
  readRosterSort,
  saveRosterSort,
  sortCharacters,
  type RosterSort,
} from './roster';
import RosterTab from './RosterTab';
import SkillsTab from './SkillsTab';
import StatsTab from './StatsTab';
import { BackgroundTab, EquipmentTab, RecordTab } from './StoryTabs';
import CharacterPrintSheet from './CharacterPrintSheet';
import ExampleCharacterDialog from './ExampleCharacterDialog';
import ExportMenu, { type ExportFormat } from './ExportMenu';
import { downloadCharacterXlsx } from './characterWorkbook';
import BookOpening from './BookOpening';
import PageLeaf from './PageLeaf';
import { useBookOpening } from './useBookOpening';
import { usePageFlip } from './usePageFlip';
import ConfirmDialog from '../../components/ConfirmDialog';
import TopNav from '../../components/TopNav';
import NotebookDice from '../room-lobby/pl/NotebookDice';
import { DICE_SIDE } from '../room-lobby/pl/notebookDiceLayout';
import './CharactersPage.css';

// 我的角色卡＋角色卡編輯器（character-card / character-sheet）。
// 筆記本以 1929×1054 的固定尺寸排版，再依視窗大小整體縮放。

const STAGE_WIDTH = 1929;
const STAGE_HEIGHT = 1054;

/** 進場翻開封面要用到的圖，都準備好才播（useBookOpening）。 */
const OPENING_IMAGES = [handbookImage, notebookImage];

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
const TAB_ORDER = TABS.map(({ id }) => id);

// 不自動存檔：只有按「確定新增／確定修改」才存。
type SaveState = 'idle' | 'saving' | 'error';
const SAVE_MESSAGES: Record<SaveState, string> = {
  idle: '',
  saving: '存檔中…',
  error: '存檔失敗，請再按一次確定',
};

/**
 * 筆記本的縮放比例。外框（.characters__fit）用 flex 撐滿導覽列與標題列以外的剩餘空間，
 * 這裡只量外框本身的內容大小；上方高度改變（字型載入、換行、加導覽列）時外框跟著變，
 * ResizeObserver 會自動重算，頁面不會多出捲動。
 *
 * 不管目前有沒有顯示骰子，都先留好右側骰子的位置：否則從總覽進編輯時，
 * 筆記本會在翻頁到一半時縮放、往左挪，看起來像書跟著翻頁移動。
 */
function useStageScale() {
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
      // 右側骰子（#65）：筆記本＋骰子整排的寬度 = (STAGE_WIDTH - tuck) × scale + extra，
      // 和大廳建立新角色彈窗的算法相同。
      const byWidth = (width - DICE_SIDE.extra) / (STAGE_WIDTH - DICE_SIDE.tuck);
      setScale(Math.max(0.2, Math.min(byWidth, height / STAGE_HEIGHT)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, scale };
}

export default function CharactersPage() {
  const [characters, setCharacters] = useState<MyCharacter[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [tab, setTabNow] = useState<TabId>('roster');
  // 換分頁一律翻頁：setTab 會先拍下舊頁再換，由 PageLeaf 播放翻頁（usePageFlip）。
  const sheetRef = useRef<HTMLDivElement>(null);
  const turn = usePageFlip(TAB_ORDER, 'roster', setTabNow, sheetRef);
  const { flip, turnTo: setTab, endFlip } = turn;
  // 進入頁面時，從闔上的手冊翻開成筆記本（#237）。
  const stageRef = useRef<HTMLDivElement>(null);
  const { phase: opening, endOpening } = useBookOpening(OPENING_IMAGES);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<RosterSort>(readRosterSort);
  const [rosterPage, setRosterPage] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  // 存檔失敗的原因（版本衝突、肖像上傳失敗等），saveState 是 error 時顯示。
  const [saveError, setSaveError] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [confirmingEdit, setConfirmingEdit] = useState(false);
  // 有沒有還沒按確定的修改。
  const [dirty, setDirty] = useState(false);
  // 匯出後的提示（#108）、範例角色立繪沒存成功的提醒，編輯或換角色時清掉。
  const [exportMessage, setExportMessage] = useState('');
  // 正在列印（匯出 PDF）的角色卡：已存檔的版本，列印視窗關掉後清掉。
  const [printing, setPrinting] = useState<Character | null>(null);
  // 「使用範例角色」視窗
  const [isPickingExample, setIsPickingExample] = useState(false);
  // 「確定離開？」確認框（返回鍵、調查員分頁）；導覽列連結被擋下時看 blocker.state。
  const [leaving, setLeaving] = useState<'roster' | null>(null);
  // 總覽以外的分頁在筆記本右側放擲骰工具（#65，沿用 #53 的創角骰子）。
  const hasDice = tab !== 'roster' && draft !== null;
  const { ref: fitRef, scale } = useStageScale();

  const draftRef = useRef<Draft | null>(null);
  draftRef.current = draft;

  useEffect(() => {
    const controller = new AbortController();
    listMyCharacters(controller.signal)
      .then(setCharacters)
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setLoadError(error instanceof Error ? error.message : '讀取角色失敗');
      });
    return () => controller.abort();
  }, []);

  const update: UpdateDraft = useCallback((recipe) => {
    setDirty(true);
    setExportMessage('');
    setDraft((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      recipe(next);
      return next;
    });
  }, []);

  /** 存檔後更新草稿的版本和角色列表。 */
  const applySaved = (saved: MyCharacter) => {
    setDraft((draft) =>
      draft?.id === saved.id ? { ...draft, updatedAt: saved.updatedAt } : draft,
    );
    setCharacters((list) => list?.map((item) => (item.id === saved.id ? saved : item)) ?? list);
  };

  /** 按「確定新增」建立角色後：草稿換成正式的 id，角色放進列表。 */
  const applyCreated = (created: MyCharacter) => {
    setDraft((draft) =>
      draft?.id === NEW_DRAFT_ID
        ? { ...draft, id: created.id, updatedAt: created.updatedAt }
        : draft,
    );
    setCharacters((list) => [created, ...(list ?? [])]);
  };

  /** 存檔目前的草稿，成功回傳 true。 */
  const persist = async (): Promise<boolean> => {
    const current = draftRef.current;
    if (!current) return true;
    const isNew = current.id === NEW_DRAFT_ID;
    const apply = isNew ? applyCreated : applySaved;
    setSaveState('saving');
    try {
      const changes = toChanges(current);
      apply(await (isNew ? createCharacter(changes) : saveCharacter(current.id, changes)));
      setDirty(false);
      setSaveState('idle');
      return true;
    } catch (error) {
      // 欄位已經存好、只有肖像失敗：更新版本，再按一次確定才不會變成版本衝突；
      // 新增的角色這時已經建立，換成正式的 id，再按一次才不會重複新增
      if (error instanceof PortraitUploadError) apply(error.saved);
      setSaveError(error instanceof Error ? error.message : SAVE_MESSAGES.error);
      setSaveState('error');
      return false;
    }
  };

  const open = (next: Draft) => {
    setSaveState('idle');
    setDirty(false);
    setExportMessage('');
    setDraft(next);
    setTab('identity');
  };

  const pick = (id: string) => {
    const character = characters?.find((item) => item.id === id);
    if (character) open(toDraft(character));
  };

  // 這時只開空白草稿，按「確定新增」才建立角色；中途離開、重新整理都不會留下空白角色。
  const create = () => {
    setQuery('');
    setRosterPage(0);
    open(createBlankDraft());
  };

  /** 範例角色已經存進資料庫：放進列表並直接打開，讓使用者看到領到的角色卡。 */
  const addExample = (created: MyCharacter, warning = '') => {
    setIsPickingExample(false);
    setQuery('');
    setRosterPage(0);
    setCharacters((list) => [created, ...(list ?? [])]);
    open(toDraft(created));
    setExportMessage(warning);
  };

  // 編輯分頁的右上角按鈕：新增中的角色顯示「確定新增」、原有的角色顯示「確定修改」，
  // 按下後存檔並回到角色總覽。總覽時顯示「新增調查員」。
  const isEditing = tab !== 'roster' && draft !== null;
  const isCreating = isEditing && draft.id === NEW_DRAFT_ID;
  // 使用中的角色（character-sheet「Character in use」）：可以打開、換分頁，但全部唯讀，
  // 沒有「確定修改」和「刪除調查員」；遊戲房的數值修改由房間 API 存回
  const inUseRoomCode =
    isEditing && !isCreating
      ? (characters?.find((item) => item.id === draft.id)?.inUseRoomCode ?? null)
      : null;
  const isInUse = inUseRoomCode !== null;
  const confirmEdit = async () => {
    if (!(await persist())) return;
    setConfirmingEdit(false);
    setTab('roster');
  };

  /** 右上角確定按鈕：新增直接存；原有角色有修改時先跳「確定修改？」，沒修改就直接回總覽。 */
  const onConfirmButton = () => {
    if (isCreating) void confirmEdit();
    else if (dirty) {
      setSaveState('idle');
      setConfirmingEdit(true);
    } else setTab('roster');
  };

  // 沒按確定就要離開編輯分頁時，先跳「確定離開？」。
  // 返回鍵、調查員分頁走 backToRoster；導覽列連結、瀏覽器上一頁由 useBlocker 擋下。
  const needsConfirm = isEditing && (isCreating || dirty);
  const blocker = useBlocker(needsConfirm);

  // 重新整理、關閉分頁（Leave with unsaved edits）：useBlocker 擋不到，改用瀏覽器內建的
  // 離開確認視窗，樣式和文字由瀏覽器決定。沒有未儲存的修改時不掛，避免多跳視窗。
  useEffect(() => {
    if (!needsConfirm) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true; // 舊版瀏覽器只認 returnValue
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [needsConfirm]);

  /** 放棄這次編輯：新增中的角色還沒存進資料庫，丟掉草稿就好；原有角色不保存修改。 */
  const discardEdits = () => {
    setDraft(null);
    setDirty(false);
    setSaveState('idle');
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

  /**
   * 匯出角色卡（#108）：選 PDF 或 Excel。
   * - PDF：放上列印版角色卡、打開瀏覽器的列印視窗，使用者選「另存為 PDF」存檔。
   * - Excel：直接下載 .xlsx 檔。
   * 匯出的是已存檔的版本，還沒按確定的修改不算，有的話提示使用者。
   */
  const exportCharacter = (format: ExportFormat) => {
    const saved = characters?.find((item) => item.id === draft?.id);
    if (!saved) return;
    if (dirty) setExportMessage('匯出的是上次儲存的內容，尚未儲存的修改不包含在內');
    if (format === 'xlsx') {
      if (!dirty) setExportMessage('已下載 Excel 檔');
      downloadCharacterXlsx(saved);
      return;
    }
    if (!dirty) setExportMessage('在列印視窗選「另存為 PDF」即可存檔');
    setPrinting(saved);
  };

  // 列印版角色卡放上去之後才列印；PDF 預設檔名取自網頁標題，所以暫時改成角色名稱
  useEffect(() => {
    if (!printing) return;
    const originalTitle = document.title;
    document.title = printing.name.trim() || '未命名調查員';
    const finish = () => setPrinting(null);
    window.addEventListener('afterprint', finish);
    // 等肖像圖片排好版再開列印視窗
    const frame = window.requestAnimationFrame(() => window.print());
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('afterprint', finish);
      document.title = originalTitle;
    };
  }, [printing]);

  const remove = async () => {
    if (!draft) return;
    setDeleteError('');
    try {
      // 還沒按「確定新增」的角色不在資料庫裡，丟掉草稿就好
      if (draft.id !== NEW_DRAFT_ID) await deleteCharacter(draft.id);
      setCharacters((list) => list?.filter((item) => item.id !== draft.id) ?? list);
      setDirty(false);
      setDraft(null);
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
  // 依最後編輯時間排序：存檔後 updatedAt 變新，角色會馬上換到新位置
  const filtered = useMemo(
    () =>
      sortCharacters(
        (characters ?? []).filter((character) => matchesSearch(character, query)),
        sort,
      ),
    [characters, query, sort],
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
          onPick={pick}
          onCreate={create}
          onUseExample={() => setIsPickingExample(true)}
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
    <div
      className={`characters-layout${opening === 'playing' ? ' characters-layout--opening' : ''}`}
    >
      <TopNav current="characters" onBack={isEditing ? backToRoster : undefined} />
      <main className="characters">
        <header className="characters__top">
          <h1 className="characters__title">
            調查員檔案夾 <small>{subtitle}</small>
          </h1>
          <div className="characters__actions">
            {tab === 'roster' && (
              <button
                type="button"
                className="characters__sort"
                aria-label={`排序：${ROSTER_SORT_LABELS[sort]}在前，按一下切換`}
                onClick={() => {
                  const next: RosterSort = sort === 'recent' ? 'oldest' : 'recent';
                  setSort(next);
                  saveRosterSort(next);
                  setRosterPage(0);
                }}
              >
                <span aria-hidden="true">⇅</span> {ROSTER_SORT_LABELS[sort]}
              </button>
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
                {isInUse
                  ? `這個角色正在房間中使用，無法編輯（房號 ${inUseRoomCode}）`
                  : saveState !== 'idle'
                    ? (saveState === 'error' && saveError) || SAVE_MESSAGES[saveState]
                    : exportMessage || (dirty ? '尚未儲存' : '')}
              </span>
            )}
            {isEditing ? (
              !isInUse && (
                <button
                  type="button"
                  className="characters__button characters__button--primary"
                  disabled={saveState === 'saving'}
                  onClick={onConfirmButton}
                >
                  {isCreating ? '確定新增' : '確定修改'}
                </button>
              )
            ) : (
              // 列表讀完才能新增，否則讀完的列表會把剛新增的角色蓋掉
              <button
                type="button"
                className="characters__button"
                disabled={!characters}
                onClick={create}
              >
                新增調查員
              </button>
            )}
            {/* 匯出已存檔的角色卡成 PDF 或 Excel（#108）；剛建立、還沒按「確定新增」的角色還不能匯出 */}
            {isEditing && !isCreating && <ExportMenu onExport={exportCharacter} />}
            {/* 刪除的是正在編輯的角色，總覽沒有選定角色，所以只在編輯分頁顯示；使用中不能刪 */}
            {isEditing && !isInUse && (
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
                // 總覽沒有骰子也一樣留位置，筆記本才不會在翻頁時移動（useStageScale）
                left: -(DICE_SIDE.extra - DICE_SIDE.tuck * scale) / 2,
              } as CSSProperties
            }
          >
            <div
              ref={stageRef}
              className={`characters__stage${opening === 'waiting' ? ' characters__stage--waiting' : ''}`}
              style={{ transform: `scale(${scale})` }}
            >
              <div className="notebook" style={{ backgroundImage: `url(${notebookImage})` }}>
                <div
                  ref={sheetRef}
                  className="sheet"
                  role="tabpanel"
                  id={`characters-panel-${tab}`}
                >
                  {/* 使用中的角色：fieldset disabled 停用頁面上所有欄位與按鈕（分頁籤在外面，仍可切換） */}
                  <fieldset className="sheet__lock" disabled={isInUse}>
                    {renderTab()}
                  </fieldset>
                </div>
                {flip && (
                  <PageLeaf
                    key={flip.id}
                    flip={flip}
                    image={notebookImage}
                    sheetRef={sheetRef}
                    onDone={endFlip}
                  />
                )}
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
              {opening === 'playing' && (
                <BookOpening
                  cover={handbookImage}
                  image={notebookImage}
                  stageRef={stageRef}
                  onDone={endOpening}
                />
              )}
            </div>
            {hasDice && <NotebookDice derived={derived} ruleData={draft?.data} />}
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

        {isPickingExample && (
          <ExampleCharacterDialog
            onCreated={addExample}
            onClose={() => setIsPickingExample(false)}
          />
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
      {/* 匯出角色卡時才放上列印版角色卡（畫面上看不到，只在列印時出現） */}
      {printing && <CharacterPrintSheet character={printing} />}
    </div>
  );
}

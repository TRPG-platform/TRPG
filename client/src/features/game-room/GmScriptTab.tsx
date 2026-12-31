import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { sendRoomMessage } from '../../data/roomMessages';
import { findSceneUnit, loadScriptBook, type ScriptBlock, type ScriptBook } from './gmScript';
import './GmScriptTab.css';

interface GmScriptTabProps {
  code: string;
  scriptId: string | null;
  /** 分頁沒打開時仍保留（hidden），切回來時停在原本讀到的地方 */
  isOpen: boolean;
  /** 房間目前的場景名稱（背景素材的名字＝劇本場景名稱） */
  currentSceneName: string | null;
  /** 房間的背景素材；用名字對到劇本的場景 */
  scenes: { id: string; name: string }[];
  isSwitchDisabled: boolean;
  onSwitchScene: (assetId: string) => void;
}

/** 聊天區的「劇本」分頁：只有 GM 的畫面會放這個元件。 */
export default function GmScriptTab({ code, scriptId, isOpen, currentSceneName, scenes, isSwitchDisabled, onSwitchScene }: GmScriptTabProps) {
  const [book, setBook] = useState<{ scriptId: string; data?: ScriptBook; error?: string }>();
  const [unitId, setUnitId] = useState<string | null>(null);
  /** 目錄裡展開的項目：章節用 ch0、ch1…，場景用 unit id，NPC 用 npc */
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [isFollowing, setFollowing] = useState(true);
  const [toast, setToast] = useState('');
  const [pasting, setPasting] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const reader = useRef<HTMLDivElement>(null);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  useEffect(() => {
    if (!scriptId) return;
    const controller = new AbortController();
    loadScriptBook(scriptId, controller.signal).then((data) => {
      if (!controller.signal.aborted) setBook({ scriptId, data });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setBook({ scriptId, error: error instanceof Error ? error.message : '讀取劇本失敗。' });
    });
    return () => controller.abort();
  }, [scriptId]);
  const data = book?.scriptId === scriptId ? book?.data : undefined;

  function show(id: string) {
    setUnitId(id);
    const unit = data?.units[id];
    if (unit) setOpenGroups((current) => ({
      ...current, [unit.chapter === null ? 'npc' : `ch${unit.chapter}`]: true, ...(unit.kind === 'scene' ? { [id]: true } : {}),
      ...(unit.parent ? { [unit.parent]: true } : {}),
    }));
    reader.current?.scrollTo({ top: 0 });
  }
  // 第一次讀到劇本、或打開「跟隨場景」時 GM 換了背景：跳到房間目前的場景
  const followKey = data && (isFollowing || unitId === null) ? `${currentSceneName}` : null;
  useEffect(() => {
    if (!data || followKey === null) return;
    const target = findSceneUnit(data, currentSceneName);
    if (target) show(target.id);
    else if (unitId === null) {
      const first = data.chapters.flatMap((chapter) => [chapter.story, ...chapter.scenes.map((scene) => scene.unit)]).find(Boolean);
      if (first) show(first);
    }
    // show 只用到 data 和 setter，不必列進來
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, followKey]);

  function toggle(key: string) {
    setOpenGroups((current) => ({ ...current, [key]: !current[key] }));
  }
  function say(text: string) {
    window.clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = window.setTimeout(() => setToast(''), 2200);
  }
  async function paste(key: string, text: string) {
    setPasting(key);
    try {
      await sendRoomMessage(code, 'main', text.slice(0, 1000));
      say('已貼到「主要」頻道，玩家看得到了');
    } catch (error) { say(error instanceof Error ? error.message : '貼上失敗，再試一次'); }
    finally { setPasting(null); }
  }

  if (!scriptId) return <div className="gm-script" hidden={!isOpen}><p className="gm-script__note">這個房間還沒選劇本。</p></div>;
  if (book?.scriptId === scriptId && book.error) return <div className="gm-script" hidden={!isOpen}><p role="alert" className="gm-script__note">{book.error}</p></div>;
  if (!data) return <div className="gm-script" hidden={!isOpen}><p role="status" className="gm-script__note">讀取劇本中…</p></div>;

  const unit = unitId ? data.units[unitId] : undefined;
  const sceneAsset = unit?.sceneName ? scenes.find((scene) => scene.name === unit.sceneName) : undefined;
  const isRoomHere = !!unit?.sceneName && unit.sceneName === currentSceneName;
  const parent = unit?.parent ? data.units[unit.parent] : undefined;
  const chapterLabel = unit && unit.chapter !== null ? data.chapters[unit.chapter].label : '整本共用';
  const kindLabel = unit && { story: '', end: '', scene: '場景：', spot: '調查處：', npc: 'NPC：' }[unit.kind];
  const tocButton = (id: string, className: string) => <button key={id} type="button" className={className}
    aria-current={id === unitId || undefined} onMouseEnter={showFullName} onClick={() => show(id)}>{data.units[id].title}</button>;

  return (
    <div className="gm-script" hidden={!isOpen}>
      <nav className="gm-script__toc" aria-label="劇本目錄">
        <label className="gm-script__follow" title="打開時，房間換場景，閱讀區就跳到那一段">
          <span>跟隨場景</span>
          <input type="checkbox" role="switch" checked={isFollowing} onChange={(event) => setFollowing(event.target.checked)} />
        </label>
        {data.chapters.map((chapter, index) => {
          const isChapterOpen = !!openGroups[`ch${index}`];
          return <div key={`ch${index}`}>
            <button type="button" className="gm-script__group" aria-expanded={isChapterOpen} onClick={() => toggle(`ch${index}`)}>
              <span aria-hidden="true">{isChapterOpen ? '▾' : '▸'}</span><span className="gm-script__group-name" onMouseEnter={showFullName}>{chapter.label}</span>
            </button>
            {isChapterOpen && <>
              {chapter.story && tocButton(chapter.story, 'gm-script__sub')}
              {chapter.scenes.length > 0 && <p className="gm-script__toc-label">場景</p>}
              {chapter.scenes.map(({ unit: id, spots }) => {
                const item = data.units[id];
                const isSceneOpen = !!openGroups[id];
                const isHere = !!item.sceneName && item.sceneName === currentSceneName;
                return <div key={id}>
                  <div className="gm-script__scene">
                    <button type="button" className="gm-script__arrow" aria-expanded={isSceneOpen}
                      aria-label={`${isSceneOpen ? '收合' : '展開'}${item.title}的調查處`} onClick={() => toggle(id)}>{isSceneOpen ? '▾' : '▸'}</button>
                    {tocButton(id, 'gm-script__scene-name')}
                    {isHere && <svg className="gm-script__here-pin" viewBox="0 0 24 24" role="img" aria-label="目前場景"><title>房間目前在這個場景</title>
                      <path fillRule="evenodd" d="M12 1.5a8 8 0 0 0-8 8c0 5.6 6.6 12 7.3 12.6a1 1 0 0 0 1.4 0C13.4 21.5 20 15.1 20 9.5a8 8 0 0 0-8-8Zm0 4.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z" />
                    </svg>}
                    <span className="gm-script__count" title={`${spots.length} 個調查處`}>{spots.length}</span>
                  </div>
                  {isSceneOpen && <ul className="gm-script__spots" aria-label={`${item.title}的調查處`}>
                    {spots.length === 0 && <li className="gm-script__no-spot">沒有調查處</li>}
                    {spots.map((spot) => <li key={spot}>{tocButton(spot, 'gm-script__spot')}</li>)}
                  </ul>}
                </div>;
              })}
              {chapter.ends.map((id) => tocButton(id, 'gm-script__sub'))}
            </>}
          </div>;
        })}
        {data.npcs.length > 0 && <div className="gm-script__npcs">
          <button type="button" className="gm-script__group" aria-expanded={!!openGroups.npc} onClick={() => toggle('npc')}>
            <span aria-hidden="true">{openGroups.npc ? '▾' : '▸'}</span><span>NPC</span>
            <span className="gm-script__count" title={`${data.npcs.length} 位 NPC`}>{data.npcs.length}</span>
          </button>
          {openGroups.npc && data.npcs.map((id) => tocButton(id, 'gm-script__sub'))}
        </div>}
      </nav>
      <div className="gm-script__reader" ref={reader}>
        {unit && <>
          <div className="gm-script__head">
            <div>
              <small>{chapterLabel}{parent && ` › ${parent.title}`}</small>
              <h3>{kindLabel && <span className="gm-script__kind">{kindLabel}</span>}{unit.title}</h3>
            </div>
            {isRoomHere && <span className="gm-script__here" title="房間目前在這個場景"><span className="gm-script__here-dot" aria-hidden="true" />目前場景</span>}
            {unit.kind === 'scene' && sceneAsset && !isRoomHere && <button type="button" disabled={isSwitchDisabled}
              onClick={() => { onSwitchScene(sceneAsset.id); say(`房間場景換成「${sceneAsset.name}」`); }}>切換到這個場景</button>}
            {parent && <button type="button" onClick={() => show(parent.id)}>‹ 回到場景</button>}
          </div>
          {unit.npcs && <p className="gm-script__desc">NPC：{unit.npcs}</p>}
          {unit.blocks.length === 0 && <p className="gm-script__desc">這裡還沒有寫內容。</p>}
          {unit.blocks.map((block, index) => <Block key={index} block={block} isPasting={pasting === `${unit.id}-${index}`}
            onPaste={(text) => void paste(`${unit.id}-${index}`, text)} />)}
        </>}
      </div>
      {toast && <p role="status" className="gm-script__toast">{toast}</p>}
    </div>
  );
}

/** 名稱被裁成「…」時，滑鼠停著才浮出全名 */
function showFullName({ currentTarget }: MouseEvent<HTMLElement>) {
  currentTarget.title = currentTarget.scrollWidth > currentTarget.clientWidth ? currentTarget.textContent ?? '' : '';
}

/** 每行開頭的「檢定、成功、失敗」加粗，帶團時比較好找 */
function withResultBold(text: string) {
  return text.split(/^(檢定|成功|失敗)(?=[｜|：:])/m).map((part, index) => index % 2 ? <b key={index}>{part}</b> : part);
}

function Block({ block, isPasting, onPaste }: { block: ScriptBlock; isPasting: boolean; onPaste: (text: string) => void }) {
  if (block.type === 'quote') return <div className="gm-script__quote">
    <div><small>朗讀給玩家聽</small><p>{block.text}</p></div>
    <button type="button" disabled={isPasting} onClick={() => onPaste(block.text)}>{isPasting ? '貼上中…' : '貼到主要'}</button>
  </div>;
  if (block.type === 'heading') return <h4 className="gm-script__heading">{block.text}</h4>;
  if (block.type === 'action') return <div className="gm-script__action">
    {block.label && <b>{block.label}</b>}{block.text && <p>{withResultBold(block.text)}</p>}
  </div>;
  if (block.type === 'table') return <div className="gm-script__table-wrap">
    <table className="gm-script__table">
      <thead><tr>{block.head.map((cell, index) => <th key={index}>{cell}</th>)}</tr></thead>
      <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, index) => <td key={index}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>;
  return <p className={block.type === 'li' ? 'gm-script__li' : 'gm-script__p'}>
    {block.type === 'li' && '・'}{block.label && <b>{block.label}{block.text && '：'}</b>}{withResultBold(block.text)}
  </p>;
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  const [openChapters, setOpenChapters] = useState<Record<number, boolean>>({});
  const [isFollowing, setFollowing] = useState(true);
  const [toast, setToast] = useState('');
  const [pasting, setPasting] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const reader = useRef<HTMLDivElement>(null);
  const tocRef = useRef<HTMLElement>(null);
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
    if (unit?.chapter != null) setOpenChapters((current) => ({ ...current, [unit.chapter as number]: true }));
    reader.current?.scrollTo({ top: 0 });
  }
  // 第一次讀到劇本、或打開「跟隨場景」時 GM 換了背景：跳到房間目前的場景
  const followKey = data && (isFollowing || unitId === null) ? `${currentSceneName}` : null;
  useEffect(() => {
    if (!data || followKey === null) return;
    const target = findSceneUnit(data, currentSceneName);
    if (target) show(target.id);
    else if (unitId === null) setUnitId(Object.keys(data.units)[0] ?? null);
    // show 只用到 data 和 setter，不必列進來
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, followKey]);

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

  // 目錄裡的地標圖示：水平位置固定對準上方「場外」分頁的正中間（視窗大小改變時重算）
  useLayoutEffect(() => {
    const toc = tocRef.current;
    const chat = toc?.closest('.game-room__chat');
    if (!toc || !chat || !isOpen) return;
    const place = () => {
      const tab = [...chat.querySelectorAll('.game-room__chat-tabs > button')].find((item) => item.textContent?.trim() === '場外');
      if (!tab) { toc.style.removeProperty('--gm-pin-x'); return; }
      const tabBox = tab.getBoundingClientRect();
      toc.style.setProperty('--gm-pin-x', `${tabBox.left + tabBox.width / 2 - toc.getBoundingClientRect().left}px`);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(chat);
    return () => observer.disconnect();
  }, [isOpen, data]);

  if (!scriptId) return <div className="gm-script" hidden={!isOpen}><p className="gm-script__note">這個房間還沒選劇本。</p></div>;
  if (book?.scriptId === scriptId && book.error) return <div className="gm-script" hidden={!isOpen}><p role="alert" className="gm-script__note">{book.error}</p></div>;
  if (!data) return <div className="gm-script" hidden={!isOpen}><p role="status" className="gm-script__note">讀取劇本中…</p></div>;

  const unit = unitId ? data.units[unitId] : undefined;
  const sceneAsset = unit?.sceneName ? scenes.find((scene) => scene.name === unit.sceneName) : undefined;
  const isRoomHere = !!unit?.sceneName && unit.sceneName === currentSceneName;
  const chapterLabel = unit?.chapter != null ? data.toc.find((entry) => 'chapter' in entry && entry.chapter === unit.chapter) : undefined;

  return (
    <div className="gm-script" hidden={!isOpen}>
      <nav className="gm-script__toc" aria-label="劇本目錄" ref={tocRef}>
        <label className="gm-script__follow" title="打開時，房間換場景，閱讀區就跳到那一段">
          <span>跟隨場景</span>
          <input type="checkbox" role="switch" checked={isFollowing} onChange={(event) => setFollowing(event.target.checked)} />
        </label>
        {data.toc.map((entry) => {
          if ('unit' in entry) {
            const item = data.units[entry.unit];
            return <button key={entry.unit} type="button" aria-current={entry.unit === unitId || undefined} onClick={() => show(entry.unit)}>{item.title}</button>;
          }
          const isChapterOpen = !!openChapters[entry.chapter];
          return <div key={`ch${entry.chapter}`} className="gm-script__chapter">
            <button type="button" className="gm-script__chapter-title" aria-expanded={isChapterOpen}
              onClick={() => setOpenChapters((current) => ({ ...current, [entry.chapter]: !isChapterOpen }))}>
              {isChapterOpen ? '▾' : '▸'} {entry.label}
            </button>
            {isChapterOpen && entry.units.map((id) => {
              const item = data.units[id];
              const isHere = !!item.sceneName && item.sceneName === currentSceneName;
              return <button key={id} type="button" className="gm-script__sub" aria-current={id === unitId || undefined} onClick={() => show(id)}>
                {item.title}{isHere && <svg className="gm-script__here-pin" viewBox="0 0 24 24" role="img" aria-label="目前場景"><title>房間目前在這個場景</title>
                  <path fillRule="evenodd" d="M12 1.5a8 8 0 0 0-8 8c0 5.6 6.6 12 7.3 12.6a1 1 0 0 0 1.4 0C13.4 21.5 20 15.1 20 9.5a8 8 0 0 0-8-8Zm0 4.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z" />
                </svg>}
              </button>;
            })}
          </div>;
        })}
      </nav>
      <div className="gm-script__reader" ref={reader}>
        {unit && <>
          <div className="gm-script__head">
            <div>
              <small>{chapterLabel && 'label' in chapterLabel ? chapterLabel.label : '整本劇本'}</small>
              <h3>{unit.title}</h3>
            </div>
            {isRoomHere && <span className="gm-script__here" title="房間目前在這個場景"><span className="gm-script__here-dot" aria-hidden="true" />目前場景</span>}
            {unit.kind === 'scene' && sceneAsset && !isRoomHere && <button type="button" disabled={isSwitchDisabled}
              onClick={() => { onSwitchScene(sceneAsset.id); say(`房間場景換成「${sceneAsset.name}」`); }}>切換到這個場景</button>}
          </div>
          {unit.kind === 'scene' && (unit.desc || unit.npcs) && <p className="gm-script__desc">{unit.desc}{unit.npcs && <span>{'　NPC：'}{unit.npcs}</span>}</p>}
          {unit.blocks.map((block, index) => <Block key={index} block={block} isPasting={pasting === `${unit.id}-${index}`}
            onPaste={(text) => void paste(`${unit.id}-${index}`, text)} />)}
          {unit.npcList && <div className="gm-script__npcs">
            {unit.npcList.map((npc) => <div key={npc.name}><b>{npc.name}</b><p>{npc.note}</p></div>)}
          </div>}
        </>}
      </div>
      {toast && <p role="status" className="gm-script__toast">{toast}</p>}
    </div>
  );
}

function Block({ block, isPasting, onPaste }: { block: ScriptBlock; isPasting: boolean; onPaste: (text: string) => void }) {
  if (block.type === 'quote') return <div className="gm-script__quote">
    <div><small>朗讀給玩家聽</small><p>{block.text}</p></div>
    <button type="button" disabled={isPasting} onClick={() => onPaste(block.text)}>{isPasting ? '貼上中…' : '貼到主要'}</button>
  </div>;
  if (block.type === 'table') return <div className="gm-script__table-wrap">
    <table className="gm-script__table">
      <thead><tr>{block.head.map((cell, index) => <th key={index}>{cell}</th>)}</tr></thead>
      <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, index) => <td key={index}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>;
  return <p className={block.type === 'li' ? 'gm-script__li' : 'gm-script__p'}>
    {block.type === 'li' && '・'}{block.label && <b>{block.label}：</b>}{block.text}
  </p>;
}

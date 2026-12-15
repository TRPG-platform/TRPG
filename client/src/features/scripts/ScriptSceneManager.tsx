import { useState } from 'react';
import ConfirmDialog from '../../components/ConfirmDialog';
import { removeScriptScene, type ScriptScene, type ScriptSceneAction } from '../../data/scriptLibrary';
import ScriptEntryImage from './ScriptEntryImage';

interface ScriptSceneManagerProps {
  scenes: ScriptScene[];
  invalid?: boolean;
  /** 開場場景：依章節順序第一個有圖片的頂層場景（同 required-fields-opening.md 的開場規則） */
  openingSceneId?: string;
  onChange: (update: (current: ScriptScene[]) => ScriptScene[]) => void;
  onBusyChange: (change: number) => void;
}

export default function ScriptSceneManager({ scenes, invalid = false, openingSceneId, onChange, onBusyChange }: ScriptSceneManagerProps) {
  const [selectedId, setSelectedId] = useState(scenes[0]?.id ?? '');
  const [collapsedIds, setCollapsedIds] = useState<string[]>([]);
  const [deletingId, setDeletingId] = useState('');
  const [activePanel, setActivePanel] = useState<'content' | 'actions'>('content');
  const selected = scenes.find((scene) => scene.id === selectedId) ?? scenes[0];
  const roots = scenes.filter((scene) => !scene.parentId);
  const activeRoot = selected?.parentId ? scenes.find((scene) => scene.id === selected.parentId) : selected;
  const deleting = scenes.find((scene) => scene.id === deletingId);
  const childrenToDelete = scenes.filter((scene) => scene.parentId === deletingId).length;

  function selectScene(id: string) {
    setSelectedId(id);
    setActivePanel('content');
  }

  function addScene(parentId: string | null = null) {
    const scene: ScriptScene = {
      id: crypto.randomUUID(), name: parentId ? '未命名調查處' : '未命名場景', notes: '', parentId,
    };
    onChange((current) => [...current, scene]);
    setSelectedId(scene.id);
    setActivePanel('content');
    if (parentId) setCollapsedIds((current) => current.filter((id) => id !== parentId));
  }

  function updateScene(id: string, changes: Partial<ScriptScene>) {
    onChange((current) => current.map((scene) => scene.id === id ? { ...scene, ...changes } : scene));
  }

  function changeActions(update: (current: ScriptSceneAction[]) => ScriptSceneAction[]) {
    if (!selected) return;
    const id = selected.id;
    onChange((current) => current.map((scene) => scene.id === id
      ? { ...scene, actions: update(scene.actions ?? []) } : scene));
  }

  function addAction() {
    const item: ScriptSceneAction = { id: crypto.randomUUID(), action: '', content: '' };
    changeActions((current) => [...current, item]);
  }

  function updateAction(id: string, changes: Partial<ScriptSceneAction>) {
    changeActions((current) => current.map((item) => item.id === id ? { ...item, ...changes } : item));
  }

  return (
    <section className="script-editor__manager script-editor__scene-editor" aria-label="場景管理">
      <aside className="script-editor__entry-list script-editor__scene-directory" aria-label="場景目錄" data-invalid={invalid}>
        <div className="script-editor__scene-directory-title">
          <h3>場景目錄 <span className="script-editor__required-mark" aria-hidden="true">＊</span></h3>
          <small>{roots.length} 場景 · {scenes.length - roots.length} 調查處</small>
        </div>
        <div className="script-editor__scene-directory-scroll">
        {roots.length === 0 && <p className="script-editor__manager-empty">點下方「新增場景」建立資料夾。</p>}
        <ul className="script-editor__scene-tree">
          {roots.map((root) => {
            const children = scenes.filter((scene) => scene.parentId === root.id);
            const isExpanded = !collapsedIds.includes(root.id);
            return (
              <li key={root.id} className="script-editor__scene-folder" data-active={activeRoot?.id === root.id}>
                <div className="script-editor__scene-row" data-selected={selected?.id === root.id}>
                  <button
                    type="button"
                    className="script-editor__folder-toggle"
                    aria-label={`${isExpanded ? '收合' : '展開'}${root.name || '未命名場景'}`}
                    aria-expanded={isExpanded}
                    aria-controls={`scene-children-${root.id}`}
                    onClick={() => setCollapsedIds((current) => current.includes(root.id)
                      ? current.filter((id) => id !== root.id) : [...current, root.id])}
                  >{isExpanded ? '▾' : '▸'}</button>
                  <button
                    type="button"
                    className="script-editor__entry-select"
                    aria-pressed={selected?.id === root.id}
                    onClick={() => selectScene(root.id)}
                  >
                    <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                      <path d="M2 5h6l2 2h8v10H2zM2 5V3h6l2 2h8v2" />
                    </svg>
                    <span>場景：{root.name || '未命名場景'}</span>
                    {root.id === openingSceneId && <span className="script-editor__opening-badge">開場</span>}
                    <small title={`${children.length} 個調查處`}>{children.length}</small>
                  </button>
                </div>
                <ul className="script-editor__scene-children" id={`scene-children-${root.id}`} hidden={!isExpanded}>
                  {children.length === 0 && <li className="script-editor__scene-child-empty">尚未加入調查處</li>}
                  {children.map((child) => (
                    <li key={child.id}>
                      <button
                        type="button"
                        className="script-editor__entry-select script-editor__scene-child-select"
                        aria-pressed={selected?.id === child.id}
                        onClick={() => selectScene(child.id)}
                      >
                        <span>{child.name || '未命名調查處'}</span>
                      </button>
                    </li>
                  ))}
                  <li><button type="button" className="script-editor__scene-child-add" onClick={() => addScene(root.id)}>＋ 在此新增調查處</button></li>
                </ul>
              </li>
            );
          })}
        </ul>
        </div>
        <div className="script-editor__scene-directory-footer">
          <button type="button" className="script-editor__scene-create" onClick={() => addScene()}>＋ 新增場景</button>
        </div>
      </aside>
      <div className="script-editor__entry-detail script-editor__scene-form">
        <header className="script-editor__entry-heading">
          <div className="script-editor__scene-form-title" role="group" aria-label="編輯功能切換">
            <button
              type="button"
              className="script-editor__scene-panel-toggle"
              disabled={!selected}
              aria-pressed={activePanel === 'content'}
              aria-controls="script-scene-editor-panel"
              onClick={() => setActivePanel('content')}
            >
              {selected?.parentId ? '調查處編輯' : '場景編輯'}
            </button>
            <button
              type="button"
              className="script-editor__scene-panel-toggle"
              disabled={!selected}
              aria-pressed={activePanel === 'actions'}
              aria-controls="script-scene-editor-panel"
              onClick={() => setActivePanel('actions')}
            >
              PL 行動及對應內容
            </button>
          </div>
          <div className="script-editor__scene-form-tools">
            <button type="button" disabled={!selected} onClick={() => selected && setDeletingId(selected.id)}>
              {selected?.parentId ? '刪除調查處' : '刪除場景'}
            </button>
          </div>
        </header>
        {selected ? (
          <div id="script-scene-editor-panel" className="script-editor__scene-panel">
            {activePanel === 'content' ? (
            <>
            <label>
              {selected.parentId ? '調查處名稱' : '場景名稱'}
              <input maxLength={80} value={selected.name} onChange={(event) => updateScene(selected.id, { name: event.target.value })} />
            </label>
            <ScriptEntryImage
              key={selected.id}
              image={selected.image}
              required={!selected.parentId}
              invalid={invalid && !selected.parentId}
              label={selected.parentId ? '調查處圖片' : '場景圖片'}
              onChange={(image) => updateScene(selected.id, { image })}
              onBusyChange={onBusyChange}
            />
            <label className="script-editor__entry-notes">
              {selected.parentId ? '調查處敘述' : '場景敘述'}
              <textarea value={selected.notes} placeholder="描述環境、物件與可觀察到的內容…" onChange={(event) => updateScene(selected.id, { notes: event.target.value })} />
            </label>
            </>
            ) : (
            <section className="script-editor__scene-actions" aria-label="PL 行動及對應內容">
              <div className="script-editor__entry-heading">
                <h3>PL 行動及對應內容</h3>
                <button type="button" onClick={addAction}>＋ 新增 PL 行動</button>
              </div>
              {(selected.actions ?? []).length === 0 && <p className="script-editor__manager-empty">新增 PL 可能採取的行動，並填寫對應的敘述、線索或結果。</p>}
              {(selected.actions ?? []).map((item, index) => (
                <fieldset className="script-editor__scene-action" key={item.id}>
                  <legend>行動 {index + 1}</legend>
                  <label>
                    PL 行動
                    <input value={item.action} placeholder="例如：調查書架、嘗試開門…" onChange={(event) => updateAction(item.id, { action: event.target.value })} />
                  </label>
                  <label>
                    對應內容
                    <textarea value={item.content} placeholder="行動後的敘述、線索、判定或回應…" onChange={(event) => updateAction(item.id, { content: event.target.value })} />
                  </label>
                  <button type="button" className="script-editor__scene-action-remove" aria-label={`移除 PL 行動 ${index + 1}`} onClick={() => changeActions((current) => current.filter((action) => action.id !== item.id))}>移除此行動</button>
                </fieldset>
              ))}
            </section>
            )}
          </div>
        ) : <p className="script-editor__manager-empty">請先新增或從左側選取一個場景。</p>}
      </div>
      {deleting && (
        <ConfirmDialog
          title={`刪除「${deleting.name || '未命名場景'}」？`}
          confirmLabel="確定刪除"
          onCancel={() => setDeletingId('')}
          onConfirm={() => {
            onChange((current) => removeScriptScene(current, deleting.id));
            setDeletingId('');
          }}
        >
          {childrenToDelete > 0 ? `此場景及其 ${childrenToDelete} 個調查處會一併移除。儲存草稿後生效。` : '此場景會從目前編輯內容移除，儲存草稿後生效。'}
        </ConfirmDialog>
      )}
    </section>
  );
}

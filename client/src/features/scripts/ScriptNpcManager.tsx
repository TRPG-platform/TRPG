import { useState } from 'react';
import ConfirmDialog from '../../components/ConfirmDialog';
import type { ScriptNpc } from '../../data/scriptLibrary';
import NpcImagePositionDialog from './NpcImagePositionDialog';
import ScriptEntryImage from './ScriptEntryImage';
import { shrinkNpcImage } from './shrinkNpcImage';

interface ScriptNpcManagerProps {
  npcs: ScriptNpc[];
  onChange: (update: (current: ScriptNpc[]) => ScriptNpc[]) => void;
  onBusyChange: (change: number) => void;
}

export default function ScriptNpcManager({ npcs, onChange, onBusyChange }: ScriptNpcManagerProps) {
  const [editingId, setEditingId] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [adjusting, setAdjusting] = useState<{ id: string; url: string }>();
  const adjustingNpc = npcs.find((npc) => npc.id === adjusting?.id);
  const deleting = npcs.find((npc) => npc.id === deletingId);

  function addNpc() {
    const npc: ScriptNpc = { id: crypto.randomUUID(), name: '', notes: '' };
    onChange((current) => [...current, npc]);
    setEditingId(npc.id);
  }

  function updateNpc(id: string, changes: Partial<ScriptNpc>) {
    onChange((current) => current.map((npc) => npc.id === id ? { ...npc, ...changes } : npc));
  }

  return (
    <section className="script-editor__manager script-editor__manager--npc" aria-label="NPC 管理">
      {npcs.length === 0 && <p className="script-editor__manager-empty">目前沒有 NPC，點下方按鈕新增。</p>}
      <ul className="script-editor__npc-cards">
        {npcs.map((npc) => {
          const isEditing = editingId === npc.id;
          const name = npc.name || '未命名 NPC';
          return (
            <li key={npc.id} className="script-editor__npc-card-row">
              <article className="script-editor__npc-card" aria-label={name}>
                <div className="script-editor__npc-portrait">
                <ScriptEntryImage
                  compact
                  portrait
                  image={npc.image}
                  label={`${name}的立繪`}
                  onChange={(image) => updateNpc(npc.id, { image, imagePosition: undefined })}
                  prepare={shrinkNpcImage}
                  onAdjust={(url) => setAdjusting({ id: npc.id, url })}
                  onBusyChange={onBusyChange}
                />
                  <small className="script-editor__npc-image-hint">建議使用去背的半身圖（PNG 或 WebP）</small>
                </div>
                <div className="script-editor__npc-copy">
                  {isEditing ? (
                    <>
                      <label>
                        NPC 名稱
                        <input
                          autoFocus
                          maxLength={80}
                          value={npc.name}
                          placeholder="輸入 NPC 名稱"
                          onChange={(event) => updateNpc(npc.id, { name: event.target.value })}
                        />
                      </label>
                      <label>
                        NPC 介紹／備註
                        <textarea
                          value={npc.notes}
                          placeholder="身分、個性、對話與相關線索…"
                          onChange={(event) => updateNpc(npc.id, { notes: event.target.value })}
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <h3>{name}</h3>
                      <p className={npc.notes ? undefined : 'script-editor__npc-placeholder'}>
                        {npc.notes || '尚未填寫介紹，點右側鉛筆編輯。'}
                      </p>
                    </>
                  )}
                </div>
              </article>
              <div className="script-editor__npc-card-actions">
                <button
                  type="button"
                  className="script-editor__npc-edit"
                  aria-label={`${isEditing ? '完成編輯' : '編輯'}「${name}」`}
                  title={isEditing ? '完成編輯' : '編輯 NPC'}
                  aria-pressed={isEditing}
                  onClick={() => setEditingId(isEditing ? '' : npc.id)}
                >
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {isEditing ? <path d="m5 12 4 4 10-10" /> : <path d="m15 4 5 5M4 20l1-6L16 3a2.1 2.1 0 0 1 3 0l2 2a2.1 2.1 0 0 1 0 3L10 19z" />}
                  </svg>
                </button>
                <button
                  type="button"
                  aria-label={`刪除「${name}」`}
                  title="刪除 NPC"
                  onClick={() => setDeletingId(npc.id)}
                >
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6" />
                  </svg>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" className="script-editor__npc-add" onClick={addNpc}>＋ 新增 NPC</button>
      {adjusting && adjustingNpc && (
        <NpcImagePositionDialog
          name={adjustingNpc.name || '未命名 NPC'}
          url={adjusting.url}
          position={adjustingNpc.imagePosition}
          onCancel={() => setAdjusting(undefined)}
          onApply={(imagePosition) => {
            updateNpc(adjusting.id, { imagePosition });
            setAdjusting(undefined);
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`刪除「${deleting.name || '未命名 NPC'}」？`}
          confirmLabel="確定刪除"
          onCancel={() => setDeletingId('')}
          onConfirm={() => {
            onChange((current) => current.filter((npc) => npc.id !== deleting.id));
            if (editingId === deleting.id) setEditingId('');
            setDeletingId('');
          }}
        >
          此 NPC 會從目前編輯內容移除，儲存草稿後生效。
        </ConfirmDialog>
      )}
    </section>
  );
}

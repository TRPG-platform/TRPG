import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { GameRoomPreview } from '../../data';
import { roomStatFields, type StatChanges } from '../../data/roomStatEdits';

interface Props {
  player: GameRoomPreview['players'][number];
  canEditAttributes: boolean;
  onSave: (changes: StatChanges) => Promise<void>;
  onClose: () => void;
}

export default function RoomStatEditor({ player, canEditAttributes, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fields = roomStatFields(player);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const changes: StatChanges = {};
    for (const { label, value, min, max } of fields) {
      if (!(label in draft)) continue;
      const next = Number(draft[label]);
      if (!draft[label].trim() || !Number.isSafeInteger(next)) {
        setError(`${label} 請輸入整數。`);
        return;
      }
      if (next !== value) changes[label] = Math.max(min, Math.min(max, next));
    }
    setSaving(true);
    try {
      await onSave(changes);
      onClose();
    } catch {
      setSaving(false);
      setError('無法儲存數值，請確認瀏覽器允許本機儲存後再試一次。');
    }
  }

  function fieldInput(field: (typeof fields)[number], hasSteps: boolean) {
    const { label, value, min, max } = field;
    const current = draft[label] ?? String(value);
    const change = (next: string) => setDraft((previous) => ({ ...previous, [label]: next }));
    const step = (delta: number) =>
      change(String(Math.min(max, Math.max(min, Number(current) + delta))));
    return (
      <div className="room-stat-editor__field" key={label}>
        <label htmlFor={`room-stat-${label}`}>{label}</label>
        <div className="room-stat-editor__controls">
          {hasSteps && (
            <button type="button" aria-label={`${label} 減一`} onClick={() => step(-1)}>
              −
            </button>
          )}
          <input
            id={`room-stat-${label}`}
            type="number"
            inputMode="numeric"
            step="1"
            required
            disabled={!hasSteps && !canEditAttributes}
            value={current}
            onChange={(event) => change(event.target.value)}
          />
          {hasSteps && (
            <>
              <span>/ {max}</span>
              <button type="button" aria-label={`${label} 加一`} onClick={() => step(1)}>
                ＋
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const statuses = fields.filter(({ min }) => min === 0);
  const attributes = fields.filter(({ min }) => min > 0);
  return (
    <dialog
      ref={dialog}
      className="room-stat-editor"
      aria-labelledby="room-stat-editor-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <form onSubmit={submit}>
        <header>
          <h2 id="room-stat-editor-title">編輯能力值</h2>
          <p>
            {player.name} · {player.occupation}
          </p>
        </header>
        <div className="room-stat-editor__body">
          <fieldset>
            <legend>目前狀態</legend>
            <div className="room-stat-editor__status">
              {statuses.map((field) => fieldInput(field, true))}
            </div>
          </fieldset>
          <fieldset>
            <legend>角色屬性（{canEditAttributes ? '1–99' : '僅供查看'}）</legend>
            <div className="room-stat-editor__attributes">
              {attributes.map((field) => fieldInput(field, false))}
            </div>
          </fieldset>
        </div>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" disabled={saving} onClick={onClose}>
            取消
          </button>
          <button className="room-stat-editor__save" disabled={saving} type="submit">
            儲存
          </button>
        </footer>
      </form>
    </dialog>
  );
}

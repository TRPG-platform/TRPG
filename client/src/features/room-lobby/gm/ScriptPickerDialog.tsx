import type { Script, ScriptApiSummary } from '@takoyaki/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { listMyScripts } from '../../../data/scripts';
import InfoDialog from '../../../components/InfoDialog';
import { defaultMaxPlayers, MAX_ROOM_PLAYERS, maxPlayersHint } from '../maxPlayers';
import './ScriptPickerDialog.css';

// GM 選劇本（試做）：列出自己的劇本，點一本選取，按「選擇」套用到房間。
// 沒有劇本時沿用規格的「你還沒有劇本」＋建立新劇本連結（room-lobby「No scripts yet」）。

interface ScriptPickerDialogProps {
  /** 房間目前的劇本 id，打開時預先選取。 */
  currentScriptId: string | null;
  /** maxPlayers 是 GM 選的玩家人數上限（不含 GM），只有建立房間時會用到。 */
  onSelect: (script: Script | ScriptApiSummary, maxPlayers: number) => void;
  onClose: () => void;
  /** 建立房間時顯示「玩家人數上限」；房間建立後不能改，所以更換劇本時不顯示。 */
  hasMaxPlayers?: boolean;
  extraOptions?: ReactNode;
  isSubmitting?: boolean;
}

export default function ScriptPickerDialog({
  currentScriptId,
  onSelect,
  onClose,
  hasMaxPlayers = false,
  extraOptions,
  isSubmitting = false,
}: ScriptPickerDialogProps) {
  const [scripts, setScripts] = useState<(Script | ScriptApiSummary)[] | null>(null);
  const [hasError, setHasError] = useState(false);
  const [selectedId, setSelectedId] = useState(currentScriptId);
  /** GM 自己改過的人數；null 表示照劇本帶入。換選另一本劇本時重新帶入。 */
  const [customMaxPlayers, setCustomMaxPlayers] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listMyScripts(controller.signal)
      .then(setScripts)
      .catch(() => {
        if (!controller.signal.aborted) setHasError(true);
      });
    return () => controller.abort();
  }, []);

  const selected = scripts?.find((script) => script.id === selectedId) ?? null;
  const maxPlayers = customMaxPlayers ?? defaultMaxPlayers(selected?.playerMax ?? null);
  const isChanging = selected !== null && selected.id !== currentScriptId;

  function pick(scriptId: string) {
    if (scriptId === selectedId) return;
    setSelectedId(scriptId);
    setCustomMaxPlayers(null);
  }

  let content;
  if (hasError)
    content = <p className="script-picker__message">讀取劇本失敗，請關閉後再試一次。</p>;
  else if (!scripts) content = <p className="script-picker__message">讀取劇本中…</p>;
  else if (scripts.length === 0)
    content = (
      <div className="script-picker__empty">
        <p className="script-picker__message">你還沒有劇本</p>
        <Link className="info-dialog__button info-dialog__button--primary" to="/scripts/new">
          建立新劇本
        </Link>
      </div>
    );
  else
    content = (
      <ul className="script-picker__list" role="listbox" aria-label="我的劇本">
        {scripts.map((script) => (
          <li key={script.id}>
            <button
              type="button"
              role="option"
              aria-selected={script.id === selectedId}
              className="script-picker__card"
              onClick={() => pick(script.id)}
              onDoubleClick={() => { if (!isSubmitting) onSelect(script, maxPlayers); }}
            >
              {script.coverUrl ? (
                <img className="script-picker__cover" src={script.coverUrl} alt="" />
              ) : (
                <span className="script-picker__cover script-picker__cover--empty" />
              )}
              <span className="script-picker__name">{script.title}</span>
              <span className="script-picker__meta">
                {script.ruleSystem}｜{script.playerMin ?? '—'}–{script.playerMax ?? '—'} 人｜{script.sceneCount}{' '}
                場景
              </span>
              {script.id === currentScriptId && (
                <span className="script-picker__current">目前使用</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    );

  return (
    <InfoDialog
      title="選擇劇本"
      onClose={onClose}
      actions={
        <>
          <p className="script-picker__warning">玩家按下準備後，就不能再更換劇本。</p>
          <button type="button" className="info-dialog__button" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="info-dialog__button info-dialog__button--primary"
            disabled={!isChanging || isSubmitting}
            onClick={() => selected && onSelect(selected, maxPlayers)}
          >
            選擇
          </button>
        </>
      }
    >
      {content}
      {hasMaxPlayers && scripts !== null && scripts.length > 0 && (
        <div className="script-picker__max-players">
          <label htmlFor="script-picker-max-players">玩家人數上限</label>
          <select
            id="script-picker-max-players"
            aria-describedby="script-picker-max-players-hint"
            value={maxPlayers}
            disabled={!selected || isSubmitting}
            onChange={(event) => setCustomMaxPlayers(Number(event.target.value))}
          >
            {Array.from({ length: MAX_ROOM_PLAYERS }, (_, index) => (
              <option key={index + 1} value={index + 1}>
                {index + 1} 人
              </option>
            ))}
          </select>
          <span id="script-picker-max-players-hint" className="script-picker__max-players-hint">
            {selected ? maxPlayersHint(maxPlayers, selected) : '選擇劇本後會帶入劇本的人數'}
          </span>
        </div>
      )}
      {extraOptions}
    </InfoDialog>
  );
}

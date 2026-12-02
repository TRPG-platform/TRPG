import type { Script } from '@takoyaki/shared';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listMyScripts } from '../../../data/scripts';
import LobbyDialog from '../components/LobbyDialog';
import './ScriptPickerDialog.css';

// GM 選劇本（試做）：列出自己的劇本，點一本選取，按「選擇這本劇本」套用到房間。
// 沒有劇本時沿用規格的「你還沒有劇本」＋建立新劇本連結（room-lobby「No scripts yet」）。

interface ScriptPickerDialogProps {
  /** 房間目前的劇本 id，打開時預先選取。 */
  currentScriptId: string | null;
  onSelect: (script: Script) => void;
  onClose: () => void;
}

export default function ScriptPickerDialog({
  currentScriptId,
  onSelect,
  onClose,
}: ScriptPickerDialogProps) {
  const [scripts, setScripts] = useState<Script[] | null>(null);
  const [hasError, setHasError] = useState(false);
  const [selectedId, setSelectedId] = useState(currentScriptId);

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
  const isChanging = selected !== null && selected.id !== currentScriptId;

  let content;
  if (hasError)
    content = <p className="script-picker__message">讀取劇本失敗，請關閉後再試一次。</p>;
  else if (!scripts) content = <p className="script-picker__message">讀取劇本中…</p>;
  else if (scripts.length === 0)
    content = (
      <div className="script-picker__empty">
        <p className="script-picker__message">你還沒有劇本</p>
        <Link className="lobby-dialog__button lobby-dialog__button--primary" to="/scripts/new">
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
              onClick={() => setSelectedId(script.id)}
              onDoubleClick={() => onSelect(script)}
            >
              {script.coverUrl ? (
                <img className="script-picker__cover" src={script.coverUrl} alt="" />
              ) : (
                <span className="script-picker__cover script-picker__cover--empty" />
              )}
              <span className="script-picker__name">{script.title}</span>
              <span className="script-picker__meta">
                {script.ruleSystem}｜{script.playerMin}–{script.playerMax} 人｜{script.sceneCount}{' '}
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
    <LobbyDialog
      title="選擇劇本"
      onClose={onClose}
      actions={
        <>
          <p className="script-picker__warning">玩家按下準備後，就不能再更換劇本。</p>
          <button type="button" className="lobby-dialog__button" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="lobby-dialog__button lobby-dialog__button--primary"
            disabled={!isChanging}
            onClick={() => selected && onSelect(selected)}
          >
            選擇這本劇本
          </button>
        </>
      }
    >
      {content}
    </LobbyDialog>
  );
}

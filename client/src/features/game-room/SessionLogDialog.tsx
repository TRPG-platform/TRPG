import { useEffect, useId, useRef, useState } from 'react';
import type { SessionLogInclude } from '@takoyaki/shared';
import { loadSessionLog } from '../../data/sessionLog';
import { downloadSessionLog } from './sessionLogHtml';
import '../../components/ConfirmDialog.css';
import './SessionLog.css';

// 匯出團錄的視窗（session-log-export「Export the session log」）。
// 兩個入口共用：遊戲房右欄、遊玩結束頁（/game-end）。

const OPTIONS: { id: SessionLogInclude; label: string }[] = [
  { id: 'ooc', label: '場外' },
  { id: 'whisper', label: '我的私訊' },
  { id: 'note', label: '我的備忘錄' },
];

interface SessionLogDialogProps {
  roomCode: string;
  isGm: boolean;
  /** 取消或下載完成後關閉 */
  onClose: () => void;
}

export default function SessionLogDialog({ roomCode, isGm, onClose }: SessionLogDialogProps) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const request = useRef<AbortController | null>(null);
  const [includes, setIncludes] = useState<SessionLogInclude[]>([]);
  const [isExporting, setIsExporting] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    cancelRef.current?.focus();
    // 匯出途中關閉視窗就取消，不再下載
    return () => request.current?.abort();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function download() {
    const controller = new AbortController();
    request.current = controller;
    setIsExporting(true);
    setHasError(false);
    try {
      const log = await loadSessionLog(roomCode, includes, controller.signal);
      if (controller.signal.aborted) return;
      downloadSessionLog(log);
      onClose();
    } catch {
      if (controller.signal.aborted) return;
      setHasError(true);
      setIsExporting(false);
    }
  }

  return (
    <div className="confirm-dialog__backdrop" onClick={onClose}>
      <div
        className="confirm-dialog session-log"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="confirm-dialog__title">
          匯出團錄
        </h2>
        <p className="confirm-dialog__message">
          下載成一個 HTML 檔，離線也能閱讀。固定包含主要頻道、線索和擲骰紀錄。
        </p>
        <fieldset className="session-log__options" disabled={isExporting}>
          <legend>另外加入</legend>
          {/* GM 沒有備忘錄，不顯示「我的備忘錄」 */}
          {OPTIONS.filter(({ id }) => !isGm || id !== 'note').map(({ id, label }) => (
            <label key={id}>
              <input
                type="checkbox"
                checked={includes.includes(id)}
                onChange={(event) => {
                  const { checked } = event.target;
                  setIncludes((current) =>
                    checked ? [...current, id] : current.filter((item) => item !== id),
                  );
                }}
              />
              {label}
            </label>
          ))}
        </fieldset>
        {isGm && (
          <p className="confirm-dialog__message">這份團錄包含暗骰結果，分享給玩家前請留意。</p>
        )}
        {hasError && (
          <p className="confirm-dialog__error" role="alert">
            匯出失敗，請再試一次。
          </p>
        )}
        <div className="confirm-dialog__actions">
          <button
            ref={cancelRef}
            type="button"
            className="confirm-dialog__button"
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            className="confirm-dialog__button confirm-dialog__button--primary"
            disabled={isExporting}
            onClick={() => void download()}
          >
            {isExporting ? '匯出中…' : '下載'}
          </button>
        </div>
      </div>
    </div>
  );
}

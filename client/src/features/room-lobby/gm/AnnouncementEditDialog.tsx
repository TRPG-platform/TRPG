import { useId, useState } from 'react';
import type { LobbyAnnouncement } from '../../../data/roomLobby';
import LobbyDialog from '../components/LobbyDialog';
import './AnnouncementEditDialog.css';

// GM 編輯佈告欄（room-lobby「GM announcement」）：純文字最多 1000 字。
// 團務須知改成房間內的內容，在「閱讀團務須知」視窗裡編輯，這裡不再填連結。
// 按「發布」更新公告；按「清除公告」移除整則公告。

const MAX_LENGTH = 1000;

interface AnnouncementEditDialogProps {
  announcement: LobbyAnnouncement | null;
  /** 傳 null 代表清除公告。 */
  onSave: (announcement: LobbyAnnouncement | null) => void;
  onClose: () => void;
}

export default function AnnouncementEditDialog({
  announcement,
  onSave,
  onClose,
}: AnnouncementEditDialogProps) {
  const bodyId = useId();
  const [body, setBody] = useState(announcement?.body ?? '');
  const [error, setError] = useState('');

  function publish() {
    if (!body.trim()) {
      setError('請輸入公告內容；要移除公告請按「清除公告」。');
      return;
    }
    onSave({
      body: body.trim(),
      updatedAt: new Date().toISOString(),
    });
  }

  return (
    <LobbyDialog
      title="編輯佈告欄"
      onClose={onClose}
      actions={
        <>
          {announcement && (
            <button
              type="button"
              className="lobby-dialog__button announcement-edit__clear"
              onClick={() => onSave(null)}
            >
              清除公告
            </button>
          )}
          <button type="button" className="lobby-dialog__button" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="lobby-dialog__button lobby-dialog__button--primary"
            onClick={publish}
          >
            發布
          </button>
        </>
      }
    >
      <div className="announcement-edit">
        <label htmlFor={bodyId} className="announcement-edit__label">
          公告內容
        </label>
        <textarea
          id={bodyId}
          className="announcement-edit__body"
          rows={10}
          maxLength={MAX_LENGTH}
          placeholder="寫給玩家的開團須知、時間提醒、準備事項…"
          value={body}
          onChange={(event) => {
            setBody(event.target.value);
            setError('');
          }}
        />
        <p className="announcement-edit__count">
          {body.length} / {MAX_LENGTH}
        </p>

        {error && (
          <p className="announcement-edit__error" role="alert">
            ⚠ {error}
          </p>
        )}
      </div>
    </LobbyDialog>
  );
}

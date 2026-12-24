import { useId, useState, type ReactNode } from 'react';
import type { LobbyGuide } from '../../../data/roomLobby';
import { DEFAULT_GUIDE, GUIDE_MAX_LENGTH } from '../../../data/roomGuide';
import { formatDateTime } from '../lobbyFormat';
import InfoDialog from '../../../components/InfoDialog';
import './GuideDialog.css';

// 團務須知視窗（試做）：大廳點「閱讀團務須知」打開。
// 所有人都能閱讀；GM（有傳 onSave）可以按「編輯」切到編輯模式。
// 內容是純文字：「## 」開頭是段落標題、「- 」開頭是條列，其他是一般段落。

/** 把團務須知的純文字轉成標題、條列與段落。不支援其他語法，也不會插入 HTML。 */
function renderGuide(body: string): ReactNode[] {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flushList = () => {
    if (list.length === 0) return;
    blocks.push(
      <ul key={`list-${blocks.length}`} className="guide__list">
        {list.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>,
    );
    list = [];
  };
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('- ')) {
      list.push(line.slice(2));
      continue;
    }
    flushList();
    if (!line) continue;
    if (line.startsWith('## ')) {
      blocks.push(
        <h3 key={`h-${blocks.length}`} className="guide__heading">
          {line.slice(3)}
        </h3>,
      );
    } else {
      blocks.push(
        <p key={`p-${blocks.length}`} className="guide__paragraph">
          {line}
        </p>,
      );
    }
  }
  flushList();
  return blocks;
}

interface GuideDialogProps {
  guide: LobbyGuide | null;
  /** 只有 GM 傳：可以編輯。傳 null 代表清空。 */
  onSave?: (guide: LobbyGuide | null) => void;
  onClose: () => void;
}

export default function GuideDialog({ guide, onSave, onClose }: GuideDialogProps) {
  const textId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const isEditing = draft !== null;
  const canEdit = onSave !== undefined;

  function save() {
    if (!onSave || draft === null) return;
    const body = draft.trim();
    onSave(body ? { body, updatedAt: new Date().toISOString() } : null);
    setDraft(null);
  }

  let actions: ReactNode = null;
  if (isEditing) {
    actions = (
      <>
        <button
          type="button"
          className="info-dialog__button guide__reset"
          onClick={() => setDraft(DEFAULT_GUIDE)}
        >
          恢復預設內容
        </button>
        <button type="button" className="info-dialog__button" onClick={() => setDraft(null)}>
          取消
        </button>
        <button
          type="button"
          className="info-dialog__button info-dialog__button--primary"
          onClick={save}
        >
          儲存
        </button>
      </>
    );
  } else if (canEdit) {
    actions = (
      <button
        type="button"
        className="info-dialog__button info-dialog__button--primary"
        onClick={() => setDraft(guide?.body ?? DEFAULT_GUIDE)}
      >
        編輯團務須知
      </button>
    );
  }

  return (
    <InfoDialog
      title={isEditing ? '編輯團務須知' : '團務須知'}
      onClose={isEditing ? () => setDraft(null) : onClose}
      actions={actions}
    >
      {isEditing ? (
        <div className="guide-edit">
          <label htmlFor={textId} className="guide-edit__label">
            內容
          </label>
          <p className="guide-edit__hint">
            「## 」開頭是段落標題，「-
            」開頭是條列，空一行分段。內容清空後儲存，玩家就看不到團務須知。
          </p>
          <textarea
            id={textId}
            className="guide-edit__text"
            rows={16}
            maxLength={GUIDE_MAX_LENGTH}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <p className="guide-edit__count">
            {draft.length} / {GUIDE_MAX_LENGTH}
          </p>
        </div>
      ) : guide ? (
        <article className="guide">
          {renderGuide(guide.body)}
            {guide.updatedAt && <p className="guide__updated">
              最後更新：<time dateTime={guide.updatedAt}>{formatDateTime(guide.updatedAt)}</time>
            </p>}
        </article>
      ) : (
        <p className="guide__empty">
          {canEdit ? '還沒有團務須知，按「編輯團務須知」開始撰寫。' : 'GM 還沒有撰寫團務須知。'}
        </p>
      )}
    </InfoDialog>
  );
}

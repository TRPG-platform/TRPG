import { useState } from 'react';
import { signOutOtherSessions, signOutSession, type AccountSession } from '../../data/account';
import AccountDialog from './AccountDialog';

/** 「2026-12-03 21:40」：用使用者所在時區。 */
function formatLastSeen(iso: string) {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

interface DevicesDialogProps {
  sessions: AccountSession[];
  /** 登出某台之後，由帳號安全區塊重新讀取清單。 */
  onChanged: () => Promise<void>;
  onClose: () => void;
}

/** 登入中的裝置：可以登出別台，或一次登出這台以外的所有裝置。 */
export default function DevicesDialog({ sessions, onChanged, onClose }: DevicesDialogProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const others = sessions.filter((session) => !session.isCurrent);

  async function run(id: string, action: () => Promise<void>) {
    setBusyId(id);
    setError('');
    try {
      await action();
      await onChanged();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : '登出失敗，請再試一次。');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AccountDialog title="登入中的裝置" onClose={onClose} isBusy={busyId !== null}>
      <ul className="account__devices">
        {sessions.map((session) => (
          <li key={session.id} className="account__device">
            <div>
              <p className="account__device-name">{session.device}</p>
              <p className="account__hint">
                {session.isCurrent ? '這台裝置' : `最後使用 ${formatLastSeen(session.lastSeenAt)}`}
              </p>
            </div>
            {!session.isCurrent && (
              <button
                type="button"
                className="account__secondary"
                disabled={busyId !== null}
                aria-label={`登出 ${session.device}`}
                onClick={() => run(session.id, () => signOutSession(session.id))}
              >
                {busyId === session.id ? '登出中…' : '登出'}
              </button>
            )}
          </li>
        ))}
      </ul>
      {others.length === 0 && <p className="account__hint">沒有其他裝置登入。</p>}
      {error && (
        <p className="account__error" role="alert">
          {error}
        </p>
      )}
      <div className="account-dialog__actions">
        {others.length > 0 && (
          <button
            type="button"
            className="account__danger"
            disabled={busyId !== null}
            onClick={() => run('others', signOutOtherSessions)}
          >
            {busyId === 'others' ? '登出中…' : '登出其他所有裝置'}
          </button>
        )}
        <button
          type="button"
          className="account__secondary"
          data-autofocus
          disabled={busyId !== null}
          onClick={onClose}
        >
          關閉
        </button>
      </div>
    </AccountDialog>
  );
}

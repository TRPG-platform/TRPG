import { useCallback, useEffect, useId, useState } from 'react';
import { listMySessions, type AccountSession } from '../../data/account';
import DevicesDialog from './DevicesDialog';
import PasswordDialog from './PasswordDialog';

/**
 * 帳號安全：登入 Email（不能改）、「修改密碼」和「登入中的裝置」各用一個彈窗。
 * 改密碼後其他裝置會被登出，所以改完要重新讀裝置清單。
 */
export default function SecuritySection({ email }: { email: string }) {
  const headingId = useId();
  const [dialog, setDialog] = useState<'password' | 'devices' | null>(null);
  const [status, setStatus] = useState('');
  const [sessions, setSessions] = useState<AccountSession[] | null>(null);
  const [sessionsError, setSessionsError] = useState('');

  const loadSessions = useCallback(async (signal?: AbortSignal) => {
    try {
      setSessions(await listMySessions(signal));
      setSessionsError('');
    } catch (error) {
      if (signal?.aborted) return;
      setSessionsError(error instanceof Error ? error.message : '讀取登入中的裝置失敗。');
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadSessions(controller.signal);
    return () => controller.abort();
  }, [loadSessions]);

  return (
    <section className="account__card" aria-labelledby={headingId}>
      <h2 id={headingId}>帳號安全</h2>

      <div className="account__field">
        <span className="account__label">登入 Email</span>
        <p className="account__readonly">{email}</p>
      </div>

      <div className="account__setting-row">
        <span className="account__label">密碼</span>
        <button
          type="button"
          className="account__secondary"
          onClick={() => {
            setStatus('');
            setDialog('password');
          }}
        >
          修改密碼
        </button>
      </div>

      <div className="account__setting-row">
        <div>
          <span className="account__label">登入中的裝置</span>
          <p className="account__hint">
            {sessionsError || (sessions ? `${sessions.length} 台` : '讀取中…')}
          </p>
        </div>
        <button
          type="button"
          className="account__secondary"
          disabled={!sessions}
          onClick={() => {
            setStatus('');
            setDialog('devices');
          }}
        >
          管理
        </button>
      </div>

      <p className="account__status" role="status">
        {status}
      </p>

      {dialog === 'password' && (
        <PasswordDialog
          onClose={() => setDialog(null)}
          onChanged={() => {
            setDialog(null);
            setStatus('密碼已更新，其他裝置的登入已登出');
            void loadSessions();
          }}
        />
      )}
      {dialog === 'devices' && sessions && (
        <DevicesDialog
          sessions={sessions}
          onChanged={() => loadSessions()}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
}

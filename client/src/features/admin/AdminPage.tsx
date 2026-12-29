import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import type { AdminLogEntry, AdminPage as Page, AdminRoom, AdminUser } from '@takoyaki/shared';
import TopNav from '../../components/TopNav';
import { useFitToScreen } from '../../components/useFitToScreen';
import { loadMyAccount, useMyAccount } from '../../data/account';
import {
  hideRoom,
  listAdminLogs,
  listAdminRooms,
  listAdminUsers,
  suspendUser,
  unsuspendUser,
} from '../../data/admin';
import LoadingPage from '../loading/LoadingPage';
import NotFoundPage from '../not-found/NotFoundPage';
import ReasonDialog from './ReasonDialog';
import './AdminPage.css';

// 管理後台（docs/spectra/changes/admin-console/，#256）。
// 不是管理員時顯示找不到頁面，不透露有這一頁，也不讀任何管理資料；真正的權限由後端檢查。
// 沒有設計稿：版面沿用帳號設定頁的卡片、ConfirmDialog 的視窗和 tokens.css 的變數。

const TABS = [
  { id: 'users', label: '使用者' },
  { id: 'rooms', label: '房間' },
  { id: 'logs', label: '操作紀錄' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const LOAD_ERROR = '讀取失敗，請再試一次。';
const ACTION_LABELS: Record<AdminLogEntry['action'], string> = {
  suspend_user: '停權',
  unsuspend_user: '解除停權',
  hide_room: '下架',
};

/** 2026-12-18 14:05（瀏覽器的時區）。 */
function formatTime(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  const pad = (number: number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function AdminPage() {
  const account = useMyAccount();
  const [loadError, setLoadError] = useState(false);

  // api 模式還沒讀到自己的資料時先讀；讀不到就當成不是管理員
  useEffect(() => {
    if (account) return;
    const controller = new AbortController();
    loadMyAccount(controller.signal).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    });
    return () => controller.abort();
  }, [account]);

  if (!account) return loadError ? <NotFoundPage /> : <LoadingPage />;
  if (!account.isAdmin) return <NotFoundPage />;
  return <AdminConsole />;
}

function AdminConsole() {
  const fitRef = useFitToScreen<HTMLDivElement>();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('tab');
  const tab: TabId = TABS.some((item) => item.id === requested) ? (requested as TabId) : 'users';

  return (
    <div ref={fitRef} className="admin">
      <TopNav current={null} />
      <main className="admin__layout">
        <h1>管理後台</h1>
        <div className="admin__tabs" role="tablist" aria-label="管理項目">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`admin-tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls={`admin-panel-${item.id}`}
              className="admin__tab"
              onClick={() => setSearchParams(item.id === 'users' ? {} : { tab: item.id }, { replace: true })}
            >
              {item.label}
            </button>
          ))}
        </div>
        <section
          className="admin__card"
          role="tabpanel"
          id={`admin-panel-${tab}`}
          aria-labelledby={`admin-tab-${tab}`}
        >
          {tab === 'users' && <UsersTab />}
          {tab === 'rooms' && <RoomsTab />}
          {tab === 'logs' && <LogsTab />}
        </section>
      </main>
    </div>
  );
}

/**
 * 讀取一頁列表。key 改變（換頁、搜尋、操作完成）就重新讀取；
 * 操作後目前這頁沒有資料了（例如下架了最後一頁唯一的房間），就退回前一頁。
 */
function usePagedList<T>(load: (page: number, signal: AbortSignal) => Promise<Page<T>>, key: string) {
  const [page, setPage] = useState(1);
  const [reloadCount, setReloadCount] = useState(0);
  const [data, setData] = useState<Page<T> | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    load(page, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.items.length === 0 && page > 1) setPage(page - 1);
        else setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(LOAD_ERROR);
      });
    return () => controller.abort();
    // load 每次渲染都是新的函式；什麼時候要重讀由 key、page、reloadCount 決定
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, page, reloadCount]);

  return {
    data,
    error,
    page,
    setPage,
    reload: () => setReloadCount((count) => count + 1),
  };
}

function ListStatus({ error, isEmpty, emptyText }: { error: string; isEmpty: boolean | null; emptyText: string }) {
  if (error) {
    return (
      <p className="admin__status" role="alert">
        {error}
      </p>
    );
  }
  if (isEmpty === null) {
    return (
      <p className="admin__status" role="status">
        讀取中…
      </p>
    );
  }
  return isEmpty ? (
    <p className="admin__status" role="status">
      {emptyText}
    </p>
  ) : null;
}

function Pager({ data, onChange }: { data: Page<unknown> | null; onChange: (page: number) => void }) {
  if (!data || data.total <= data.pageSize) return null;
  const pages = Math.ceil(data.total / data.pageSize);
  return (
    <nav className="admin__pager" aria-label="分頁">
      <button
        type="button"
        className="admin__button"
        disabled={data.page <= 1}
        onClick={() => onChange(data.page - 1)}
      >
        上一頁
      </button>
      <span>
        第 {data.page} / {pages} 頁，共 {data.total} 筆
      </span>
      <button
        type="button"
        className="admin__button"
        disabled={data.page >= pages}
        onClick={() => onChange(data.page + 1)}
      >
        下一頁
      </button>
    </nav>
  );
}

/**
 * 表格；放不下時只在表格區裡捲動，整頁不捲動。使用時用頁碼當 key，換頁後從第一筆開始看。
 * 窄螢幕時每一列變成一張小卡，用 data-label 顯示欄位名稱。
 */
function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="admin__table-scroll" role="region" aria-label="列表" tabIndex={0}>
      <table className="admin__table">
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header} scope="col">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

// ===== 使用者 =====

function UsersTab() {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const list = usePagedList((page, signal) => listAdminUsers(query, page, signal), query);
  const [dialog, setDialog] = useState<{ user: AdminUser; action: 'suspend' | 'unsuspend' } | null>(null);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery(draft.trim());
    list.setPage(1);
  }

  const users = list.data?.items ?? [];
  return (
    <>
      <form className="admin__toolbar" role="search" onSubmit={search}>
        <label htmlFor="admin-user-search" className="admin__sr-only">
          搜尋 Email 或顯示名稱
        </label>
        <input
          id="admin-user-search"
          type="search"
          className="admin__input"
          placeholder="搜尋 Email 或顯示名稱"
          maxLength={100}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="admin__button">
          搜尋
        </button>
      </form>
      <ListStatus
        error={list.error}
        isEmpty={list.data ? users.length === 0 : null}
        emptyText={query ? '找不到符合的使用者。' : '還沒有使用者。'}
      />
      {users.length > 0 && !list.error && (
        <Table key={list.page} headers={['顯示名稱', 'Email', '註冊時間', '最後活動', '狀態', '操作']}>
          {users.map((user) => (
            <tr key={user.id}>
              <td data-label="顯示名稱">{user.displayName}</td>
              <td data-label="Email" className="admin__break">
                {user.email}
              </td>
              <td data-label="註冊時間">{formatTime(user.createdAt)}</td>
              <td data-label="最後活動">{formatTime(user.lastActiveAt)}</td>
              <td data-label="狀態">
                <UserStatus user={user} />
              </td>
              <td data-label="操作">
                {user.isAdmin ? (
                  '—'
                ) : user.suspendedAt ? (
                  <button type="button" className="admin__button" onClick={() => setDialog({ user, action: 'unsuspend' })}>
                    解除停權
                  </button>
                ) : (
                  <button
                    type="button"
                    className="admin__button admin__button--danger"
                    onClick={() => setDialog({ user, action: 'suspend' })}
                  >
                    停權
                  </button>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Pager data={list.error ? null : list.data} onChange={list.setPage} />
      {dialog && (
        <ReasonDialog
          title={`${dialog.action === 'suspend' ? '停權' : '解除停權'}「${dialog.user.displayName}」？`}
          onCancel={() => setDialog(null)}
          onConfirm={async (reason) => {
            if (dialog.action === 'suspend') await suspendUser(dialog.user, reason);
            else await unsuspendUser(dialog.user, reason);
            setDialog(null);
            list.reload();
          }}
        >
          {dialog.action === 'suspend'
            ? `${dialog.user.email} 的所有裝置會立刻登出，之後不能登入，直到解除停權。`
            : `解除後 ${dialog.user.email} 可以再登入。`}
        </ReasonDialog>
      )}
    </>
  );
}

function UserStatus({ user }: { user: AdminUser }) {
  if (user.isAdmin) return <span className="admin__badge admin__badge--admin">管理員</span>;
  if (user.suspendedAt) return <span className="admin__badge admin__badge--danger">已停權</span>;
  return <span className="admin__badge">正常</span>;
}

// ===== 房間 =====

function RoomsTab() {
  const [isInactiveOnly, setIsInactiveOnly] = useState(false);
  const list = usePagedList(
    (page, signal) => listAdminRooms(isInactiveOnly, page, signal),
    String(isInactiveOnly),
  );
  const [hiding, setHiding] = useState<AdminRoom | null>(null);
  const rooms = list.data?.items ?? [];

  return (
    <>
      <div className="admin__toolbar">
        <label className="admin__checkbox">
          <input
            type="checkbox"
            checked={isInactiveOnly}
            onChange={(event) => {
              setIsInactiveOnly(event.target.checked);
              list.setPage(1);
            }}
          />
          只看超過 30 天沒有活動
        </label>
      </div>
      <ListStatus
        error={list.error}
        isEmpty={list.data ? rooms.length === 0 : null}
        emptyText={isInactiveOnly ? '沒有超過 30 天沒有活動的房間。' : '沒有等待中或跑團中的房間。'}
      />
      {rooms.length > 0 && !list.error && (
        <Table key={list.page} headers={['房號', '劇本名稱', 'GM', '狀態', '人數', '建立時間', '最後活動', '操作']}>
          {rooms.map((room) => (
            <tr key={room.roomCode}>
              <td data-label="房號" className="admin__code">
                {room.roomCode}
              </td>
              <td data-label="劇本名稱">{room.scriptTitle ?? '（劇本已刪除）'}</td>
              <td data-label="GM">{room.gmDisplayName}</td>
              <td data-label="狀態">{room.status === 'waiting' ? '等待中' : '跑團中'}</td>
              <td data-label="人數">
                {room.memberCount}/{room.maxPlayers}
              </td>
              <td data-label="建立時間">{formatTime(room.createdAt)}</td>
              <td data-label="最後活動">{formatTime(room.lastActivityAt)}</td>
              <td data-label="操作">
                <button type="button" className="admin__button admin__button--danger" onClick={() => setHiding(room)}>
                  下架
                </button>
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Pager data={list.error ? null : list.data} onChange={list.setPage} />
      {hiding && (
        <ReasonDialog
          title={`下架房間 ${hiding.roomCode}？`}
          onCancel={() => setHiding(null)}
          onConfirm={async (reason) => {
            await hideRoom(hiding, reason);
            setHiding(null);
            list.reload();
          }}
        >
          房間會和 GM 解散一樣結束，裡面的角色恢復可用；GM 進房時會看到原因。
        </ReasonDialog>
      )}
    </>
  );
}

// ===== 操作紀錄 =====

function LogsTab() {
  const list = usePagedList((page, signal) => listAdminLogs(page, signal), 'logs');
  const logs = list.data?.items ?? [];
  return (
    <>
      <ListStatus error={list.error} isEmpty={list.data ? logs.length === 0 : null} emptyText="還沒有操作紀錄。" />
      {logs.length > 0 && !list.error && (
        <Table key={list.page} headers={['時間', '管理員', '動作', '對象', '原因']}>
          {logs.map((log) => (
            <tr key={log.id}>
              <td data-label="時間">{formatTime(log.createdAt)}</td>
              <td data-label="管理員">{log.adminDisplayName}</td>
              <td data-label="動作">{ACTION_LABELS[log.action]}</td>
              <td data-label="對象" className="admin__break">
                {log.targetLabel}
              </td>
              <td data-label="原因" className="admin__break">
                {log.reason}
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Pager data={list.error ? null : list.data} onChange={list.setPage} />
    </>
  );
}

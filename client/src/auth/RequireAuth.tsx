import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import {
  closeExpiredNotice,
  finishLapsedSession,
  loginPath,
  useExpiredNoticeOpen,
  useSessionReady,
  useSignedIn,
} from './session';
import { clearReturnPath, readReturnPath } from './returnPath';
import ConfirmDialog from '../components/ConfirmDialog';
import LoadingPage from '../features/loading/LoadingPage';

// 路由守衛（票 #10）：首頁、登入頁、忘記密碼頁、教學與資源頁以外都需要登入，
// 未登入導向登入頁，並記下原本要去的頁面，登入後回到那裡。

// 忘記密碼頁（#42）給沒辦法登入的人用，所以也不用登入。
// 教學與資源頁給還沒註冊的人先了解怎麼玩，也不用登入。
const PUBLIC_PATHS = new Set(['/', '/login', '/forgot-password', '/resources']);

export default function RequireAuth() {
  const signedIn = useSignedIn();
  const ready = useSessionReady();
  const isExpiredNoticeOpen = useExpiredNoticeOpen();
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();

  // 登入過期後到了登入頁，才真的改成未登入（見 session.ts）
  useEffect(() => {
    if (pathname === '/login') finishLapsedSession();
  }, [pathname]);

  // Google、Discord 登入成功後會回到首頁：有記住原本要去的頁面（例如邀請連結）就帶過去，只用一次
  useEffect(() => {
    if (!ready || pathname !== '/') return;
    const returnPath = readReturnPath();
    clearReturnPath();
    if (signedIn && returnPath) void navigate(returnPath, { replace: true });
  }, [ready, signedIn, pathname, navigate]);

  if (!ready) return <LoadingPage />;
  if (!signedIn && !PUBLIC_PATHS.has(pathname) && !/^\/scripts\/shared\/[a-f0-9]{64}\/?$/.test(pathname)) {
    return <Navigate to={loginPath(pathname + search + hash)} replace />;
  }

  // 用一般的換頁帶去登入頁，有未儲存內容的頁面會先跳出自己的未儲存提醒
  function goToLogin() {
    closeExpiredNotice();
    void navigate(loginPath(pathname + search + hash));
  }

  return (
    <>
      <Outlet />
      {isExpiredNoticeOpen && pathname !== '/login' && (
        <ConfirmDialog
          title="登入已過期"
          confirmLabel="重新登入"
          cancelLabel="留在這頁"
          onConfirm={goToLogin}
          onCancel={closeExpiredNotice}
        >
          請重新登入後再繼續操作。如果有還沒儲存的內容，可以先留在這頁複製下來。
        </ConfirmDialog>
      )}
    </>
  );
}

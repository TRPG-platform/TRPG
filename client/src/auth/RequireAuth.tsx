import { Navigate, Outlet, useLocation } from 'react-router';
import { loginPath, useSessionReady, useSignedIn } from './session';
import LoadingPage from '../features/loading/LoadingPage';

// 路由守衛（票 #10）：首頁、登入頁、忘記密碼頁以外都需要登入，
// 未登入導向登入頁，並記下原本要去的頁面，登入後回到那裡。

// 忘記密碼頁（#42）給沒辦法登入的人用，所以也不用登入。
const PUBLIC_PATHS = new Set(['/', '/login', '/forgot-password']);

export default function RequireAuth() {
  const signedIn = useSignedIn();
  const ready = useSessionReady();
  const { pathname, search, hash } = useLocation();

  if (!ready) return <LoadingPage />;
  if (!signedIn && !PUBLIC_PATHS.has(pathname) && !/^\/scripts\/shared\/[a-f0-9]{64}\/?$/.test(pathname)) {
    return <Navigate to={loginPath(pathname + search + hash)} replace />;
  }
  return <Outlet />;
}

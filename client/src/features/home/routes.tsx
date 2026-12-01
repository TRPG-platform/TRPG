import type { RouteObject } from 'react-router';
import { useSignedIn } from '../../auth/session';
import HomePage from './HomePage';
import SignedInHomePage from './SignedInHomePage';

// 首頁依登入狀態切換（#63）：未登入顯示 #16 的 HomePage（TV-1），
// 登入後顯示 #19 的 SignedInHomePage（TV-2）。路由由 client/src/App.tsx 自動收集。
function HomeRoute() {
  return useSignedIn() ? <SignedInHomePage /> : <HomePage />;
}

export default [{ path: '/', element: <HomeRoute /> }] satisfies RouteObject[];

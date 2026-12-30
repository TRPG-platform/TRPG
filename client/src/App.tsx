import { useSyncExternalStore } from 'react';
import { createBrowserRouter, type RouteObject } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import RequireAuth from './auth/RequireAuth';
import NotFoundPage from './features/not-found/NotFoundPage';
import ErrorPage from './features/error/ErrorPage';
import BackgroundMusicBoundary from './features/error/BackgroundMusicBoundary';
import BackgroundMusic from './features/background-music/BackgroundMusic';
import TeamPreviewBar from './features/team-preview/TeamPreviewBar';
import SiteAttackButton from './features/site-attack/SiteAttackButton';
import TakoyakiVoid from './features/takoyaki-void/TakoyakiVoid';

// 全站路由（app-shell，票 #5）。
//
// 新增頁面不用改這個檔案：在自己的功能資料夾放一個 routes.tsx，預設匯出路由陣列，
// 這裡會自動收集。例如 client/src/features/characters/routes.tsx：
//
//   import type { RouteObject } from 'react-router';
//   import CharactersPage from './CharactersPage';
//
//   export default [{ path: '/characters', element: <CharactersPage /> }] satisfies RouteObject[];
//
// 沒有任何頁面認領的網址，顯示 404 頁（features/not-found）。

const modules = import.meta.glob<{ default: RouteObject[] }>('./features/*/routes.tsx', {
  eager: true,
});

const featureRoutes = Object.entries(modules).flatMap(([file, module]) => {
  if (!Array.isArray(module.default)) {
    throw new Error(`${file} 必須用 export default 匯出路由陣列。`);
  }
  return module.default;
});

// 兩個功能宣告了同一個網址時，開發中直接在主控台提醒（只會有一個生效）。
if (import.meta.env.DEV) {
  const seen = new Map<string, number>();
  for (const route of featureRoutes) {
    if (route.path) seen.set(route.path, (seen.get(route.path) ?? 0) + 1);
  }
  for (const [path, count] of seen) {
    if (count > 1) console.warn(`路由 ${path} 被宣告了 ${count} 次，請檢查各功能的 routes.tsx。`);
  }
}

// 所有頁面都包在路由守衛裡（票 #10）：除了 RequireAuth 列出的公開頁面，未登入會被導向登入頁。
// 任何頁面（包括路由守衛本身）在顯示時出錯，都換成錯誤頁「大失敗」（features/error）。
const router = createBrowserRouter([
  {
    element: <RequireAuth />,
    errorElement: <ErrorPage />,
    children: [...featureRoutes, { path: '*', element: <NotFoundPage /> }],
  },
]);

/** 目前的網址路徑；背景音樂在路由外面，用 router.subscribe 跟著換頁。 */
function usePathname(): string {
  return useSyncExternalStore(router.subscribe, () => router.state.location.pathname);
}

/** 網址的查詢字串；測試網站的預覽頁籤用來分辨 GM／PL 視角。 */
function useSearch(): string {
  return useSyncExternalStore(router.subscribe, () => router.state.location.search);
}

export default function App() {
  const pathname = usePathname();
  const search = useSearch();
  return (
    <>
      <RouterProvider router={router} />
      {/* 遊戲外頁面的背景音樂（#105）；出錯時只讓音樂消失，網站照常使用 */}
      <BackgroundMusicBoundary>
        <BackgroundMusic pathname={pathname} />
      </BackgroundMusicBoundary>
      {/* 測試網站底部的預覽頁籤（只在測試網站分支） */}
      <TeamPreviewBar pathname={pathname} search={search} />
      {/* 測試網站彩蛋：閒置 10 秒，隨機出現「無量空處」「伏魔御廚子」「美人魚演唱會」或「章魚燒海賊團」（只在測試網站分支） */}
      <TakoyakiVoid />
      {/* 測試網站首頁的「攻擊網站」小遊戲（只在測試網站分支） */}
      {pathname === '/' && <SiteAttackButton />}
    </>
  );
}

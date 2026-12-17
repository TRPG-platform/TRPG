import type { RouteObject } from 'react-router';
import CharactersEntry from './CharactersEntry';

// 我的角色卡（#18）。路由由 client/src/App.tsx 自動收集。
export default [{ path: '/characters', element: <CharactersEntry /> }] satisfies RouteObject[];

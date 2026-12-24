import type { RouteObject } from 'react-router';
import ResourcesPage from './ResourcesPage';

// 教學與資源頁。路由由 client/src/App.tsx 自動收集。
export default [{ path: '/resources', element: <ResourcesPage /> }] satisfies RouteObject[];

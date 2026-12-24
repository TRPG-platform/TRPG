import type { RouteObject } from 'react-router';
import AdminPage from './AdminPage';

export default [{ path: '/admin', element: <AdminPage /> }] satisfies RouteObject[];

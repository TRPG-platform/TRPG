import type { RouteObject } from 'react-router';
import AccountSettingsPage from './AccountSettingsPage';

export default [{ path: '/account', element: <AccountSettingsPage /> }] satisfies RouteObject[];

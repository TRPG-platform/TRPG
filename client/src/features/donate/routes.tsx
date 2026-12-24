import type { RouteObject } from 'react-router';
import DonatePage from './DonatePage';
import DonationHistoryPage from './DonationHistoryPage';
import DonationResultPage from './DonationResultPage';

export default [
  { path: '/donate', element: <DonatePage /> },
  { path: '/donate/history', element: <DonationHistoryPage /> },
  { path: '/donate/result/:id', element: <DonationResultPage /> },
] satisfies RouteObject[];

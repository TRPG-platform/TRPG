import type { RouteObject } from 'react-router';
import DonatePage from './DonatePage';
import DonationResultPage from './DonationResultPage';

export default [
  { path: '/donate', element: <DonatePage /> },
  { path: '/donate/result/:id', element: <DonationResultPage /> },
] satisfies RouteObject[];

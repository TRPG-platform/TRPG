import ScriptSharedPage from './ScriptSharedPage';
import type { RouteObject } from 'react-router';
import { ScriptLibraryPage } from '../../pages/ScriptLibraryPage';
import { ScriptEditorPage } from './ScriptEditorPage';
import '../../pages/layout.css';

export default [
  { path: '/scripts/shared/:token', element: <ScriptSharedPage /> },
  { path: '/scripts', element: <ScriptLibraryPage /> },
  { path: '/scripts/new', element: <ScriptEditorPage /> },
  { path: '/scripts/:scriptId/edit', element: <ScriptEditorPage /> },
] satisfies RouteObject[];

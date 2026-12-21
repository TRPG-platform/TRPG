import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { isTeamPreview } from './features/team-preview/previewMode';
// 一載入就套用「減少動畫」偏好（帳號設定頁，#105），所有頁面都會生效
import './data/motionPreference';
import './styles/tokens.css';
import './styles/global.css';

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

// 測試網站的預覽模式：先裝好假後端再顯示，任何請求都不會送到真的伺服器（只在測試網站分支）
if (isTeamPreview) {
  void import('./features/team-preview/fakeBackend').then(({ installFakeBackend }) => installFakeBackend()).then(render);
} else {
  render();
}

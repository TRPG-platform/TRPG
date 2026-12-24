import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
// 一載入就套用「減少動畫」偏好（帳號設定頁，#105），所有頁面都會生效
import './data/motionPreference';
import './styles/tokens.css';
import './styles/global.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

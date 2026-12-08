import express from 'express';
import type { HealthResponse } from '@takoyaki/shared';
import { characterErrorHandler, characterRouter } from './characters/characterRoutes.js';
import { errorHandler } from './errors.js';
import { UPLOADS_DIR, UPLOADS_URL } from './uploads.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

// 角色卡：整張卡（含背景故事）可能超過全站預設的 100 KB，路由裡用自己的上限（1 MB）解析 JSON。
// 要掛在全站 express.json() 前面，不然全站的會先用 100 KB 擋掉（後端共用規格 五-3）。
app.use('/api/v1/characters', characterRouter, characterErrorHandler);

app.use(express.json());

app.get('/api/health', (_req, res) => {
  const body: HealthResponse = { ok: true };
  res.json(body);
});

// 上傳的圖片（目前只有角色肖像）。檔案類型照副檔名，副檔名是伺服器檢查過內容後取的。
app.use(
  UPLOADS_URL,
  express.static(UPLOADS_DIR, {
    index: false,
    dotfiles: 'deny',
    setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
  }),
);

// 所有錯誤最後都交給共用的 errorHandler，回 { error: { code, message, fields? } }（後端共用規格 四-1）
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`後端已啟動：http://localhost:${PORT}`);
});

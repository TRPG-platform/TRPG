import express from 'express';
import type { HealthResponse } from '@takoyaki/shared';
import { characterErrorHandler, characterRouter } from './characters/characterRoutes.js';
import { UPLOADS_DIR, UPLOADS_URL } from './uploads.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  const body: HealthResponse = { ok: true };
  res.json(body);
});

app.use('/api/characters', characterRouter, characterErrorHandler);

// 上傳的圖片（目前只有角色肖像）。檔案類型照副檔名，副檔名是伺服器檢查過內容後取的。
app.use(
  UPLOADS_URL,
  express.static(UPLOADS_DIR, {
    index: false,
    dotfiles: 'deny',
    setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
  }),
);

app.listen(PORT, () => {
  console.log(`後端已啟動：http://localhost:${PORT}`);
});

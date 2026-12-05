import express from 'express';
import type { HealthResponse } from '@takoyaki/shared';
import { characterErrorHandler, characterRouter } from './characters/characterRoutes.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  const body: HealthResponse = { ok: true };
  res.json(body);
});

app.use('/api/characters', characterRouter, characterErrorHandler);

app.listen(PORT, () => {
  console.log(`後端已啟動：http://localhost:${PORT}`);
});

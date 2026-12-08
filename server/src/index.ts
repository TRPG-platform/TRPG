import express from 'express';
import type { HealthResponse } from '@takoyaki/shared';
import { db } from './db.js';
import { roomRouter } from './room-api.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(express.json({ limit: '64kb' }));
app.use('/api/v1/rooms', roomRouter(db));

app.get('/api/health', (_req, res) => {
  const body: HealthResponse = { ok: true };
  res.json(body);
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`後端已啟動：http://localhost:${PORT}`);
});

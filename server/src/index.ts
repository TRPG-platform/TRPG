import { scriptImageRouter } from './scripts/script-image-api.js';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scriptRouter } from './scripts/script-api.js';
import { ApiError, errorHandler, notFound } from './errors.js';
import { scriptBodyError } from './scripts/script-body-error.js';
const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
import express from 'express';
import type { HealthResponse } from '@takoyaki/shared';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.get('/api/health', (_req, res) => {
  const body: HealthResponse = { ok: true };
  res.json(body);
});

const localScripts = process.env.NODE_ENV === 'development' && process.env.SCRIPT_LOCAL_API === 'true';
if (localScripts) {
  if (!process.env.DATABASE_URL || !process.env.SCRIPT_LOCAL_USER_ID) {
    throw new Error('Local script API requires DATABASE_URL and SCRIPT_LOCAL_USER_ID');
  }
  app.use('/api/v1/scripts/images', scriptImageRouter(fileURLToPath(new URL('../uploads/script-images/', import.meta.url)), process.env.SCRIPT_LOCAL_USER_ID));
  app.use(['/api/script-images', '/api/v1/script-images'], scriptImageRouter(fileURLToPath(new URL('../uploads/script-images/', import.meta.url)), process.env.SCRIPT_LOCAL_USER_ID, true));
  const { db } = await import('./db.js');
  app.use('/api/v1/scripts', express.json({ limit: '1mb' }), scriptRouter(db, process.env.SCRIPT_LOCAL_USER_ID));
  console.log('Local script API enabled with a fixed development identity');
} else {
  app.use('/api/v1/scripts', () => {
    throw new ApiError(503, 'authentication-unavailable', 'Script API authentication is not integrated');
  });
}
app.use(notFound);
app.use(scriptBodyError);
app.use(errorHandler);
app.listen(PORT, localScripts ? '127.0.0.1' : '0.0.0.0', () => {
  console.log(`後端已啟動：http://localhost:${PORT}`);
});

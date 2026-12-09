import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { HealthResponse } from '@takoyaki/shared';
import { authRouter } from './auth/router.js';
import { characterErrorHandler, characterRouter } from './characters/characterRoutes.js';
import { ApiError, errorHandler, notFound } from './errors.js';
import { scriptRouter } from './scripts/script-api.js';
import { scriptImageRouter } from './scripts/script-image-api.js';
import { scriptBodyError } from './scripts/script-body-error.js';
import { roomRouter } from './room-api.js';
import { UPLOADS_DIR, UPLOADS_URL } from './uploads.js';
const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile);
const app = express();
const PORT = Number(process.env.PORT) || 3001;
app.disable('x-powered-by');
app.use('/api/v1/characters', characterRouter, characterErrorHandler);
const localScripts = process.env.NODE_ENV === 'development' && process.env.SCRIPT_LOCAL_API === 'true';
if (localScripts) {
  if (!process.env.DATABASE_URL || !process.env.SCRIPT_LOCAL_USER_ID) throw new Error('Local script API requires DATABASE_URL and SCRIPT_LOCAL_USER_ID');
  app.use('/api/v1/scripts/images', scriptImageRouter(fileURLToPath(new URL('../uploads/script-images/', import.meta.url)), process.env.SCRIPT_LOCAL_USER_ID));
  app.use(['/api/script-images', '/api/v1/script-images'], scriptImageRouter(fileURLToPath(new URL('../uploads/script-images/', import.meta.url)), process.env.SCRIPT_LOCAL_USER_ID, true));
  const { db } = await import('./db.js');
  app.use('/api/v1/scripts', express.json({ limit: '1mb' }), scriptRouter(db, process.env.SCRIPT_LOCAL_USER_ID));
} else {
  app.use('/api/v1/scripts', () => { throw new ApiError(503, 'authentication-unavailable', 'Script API authentication is not integrated'); });
}
app.use(express.json());
const { db: roomDb } = await import('./db.js');
app.use('/api/v1/rooms', roomRouter(roomDb));
app.get('/api/health', (_req, res) => { const body: HealthResponse = { ok: true }; res.json(body); });
app.use('/api/v1/auth', authRouter);
app.use(UPLOADS_URL, express.static(UPLOADS_DIR, { index: false, dotfiles: 'deny', setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff') }));
app.use(notFound);
app.use(scriptBodyError);
app.use(errorHandler);
app.listen(PORT, '127.0.0.1', () => console.log(`後端已啟動：http://localhost:${PORT}`));

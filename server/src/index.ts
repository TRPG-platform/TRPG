import { scriptImageRouter } from './scripts/script-image-api.js';
import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';
import { scriptRouter, scriptError } from './scripts/script-api.js';
import type { ErrorRequestHandler } from 'express';
config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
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
  app.use('/api/v1/script-images', scriptImageRouter(fileURLToPath(new URL('../uploads/script-images/', import.meta.url)), process.env.SCRIPT_LOCAL_USER_ID));
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  app.use('/api/v1/scripts', express.json({ limit: '1mb' }), scriptRouter(prisma, process.env.SCRIPT_LOCAL_USER_ID));
  console.log('Local script API enabled with a fixed development identity');
} else {
  app.use('/api/v1/scripts', (_req, res) => {
    res.status(503).json({ error: { message: 'Script API authentication is not integrated' } });
  });
}
const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  void _next;
  const result = scriptError(error);
  res.status(result.status).json({ error: { message: result.message } });
};
app.use(errors);
app.listen(PORT, localScripts ? '127.0.0.1' : '0.0.0.0', () => {
  console.log(`後端已啟動：http://localhost:${PORT}`);
});

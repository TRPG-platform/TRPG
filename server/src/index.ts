import express from 'express';
import type { HealthResponse } from '@takoyaki/shared';
import { authRouter } from './auth/router.js';
import { errorHandler, notFound } from './errors.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

// 不要在回應標頭透露後端用 Express（預設會送 X-Powered-By: Express）
app.disable('x-powered-by');
app.use(express.json());

app.get('/api/health', (_req, res) => {
  const body: HealthResponse = { ok: true };
  res.json(body);
});

// 帳號：登入、我是誰、登出、寄驗證碼、註冊、忘記密碼、設新密碼
app.use('/api/v1/auth', authRouter);

// 放最後：找不到網址、所有錯誤統一格式 { error: { code, message, fields? } }
app.use(notFound);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`後端已啟動：http://localhost:${PORT}`);
});

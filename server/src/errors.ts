// 共用錯誤格式：{ error: { code, message, fields? } }
import type { ErrorRequestHandler, RequestHandler } from 'express';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const validationError = (fields: Record<string, string>) =>
  new ApiError(400, 'validation', '輸入有誤', fields);

// 找不到這支 API
export const notFound: RequestHandler = (_req, _res, next) => {
  next(new ApiError(404, 'not-found', '找不到這個網址'));
};

// 所有錯誤最後都到這裡，統一回傳格式。
// Express 靠「4 個參數」認出錯誤處理器，所以 _next 用不到也不能拿掉
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ApiError) {
    const body = {
      code: err.code,
      message: err.message,
      ...(err.fields && { fields: err.fields }),
    };
    res.status(err.status).json({ error: body });
    return;
  }
  // express.json() 解析失敗（body 不是合法 JSON）
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'validation', message: '請用 JSON 格式送資料' } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: 'internal', message: '伺服器出錯了，請稍後再試' } });
};

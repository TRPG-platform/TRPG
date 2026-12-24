import type { ErrorRequestHandler } from 'express';
import { ApiError } from '../errors.js';

// Translate feature body limits before the unchanged common error handler.
export const scriptBodyError: ErrorRequestHandler = (error, _req, _res, next) => {
  if (error?.type === 'entity.too.large') {
    next(new ApiError(413, 'payload-too-large', '資料太大，請減少內容或縮小圖片後再試。')); return;
  }
  if (error?.type === 'encoding.unsupported') {
    next(new ApiError(415, 'unsupported-encoding', '不支援的資料編碼。')); return;
  }
  next(error);
};

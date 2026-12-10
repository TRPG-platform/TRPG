import type { ErrorRequestHandler } from 'express';
import { ApiError } from '../errors.js';

// Translate feature body limits before the unchanged common error handler.
export const scriptBodyError: ErrorRequestHandler = (error, _req, _res, next) => {
  if (error?.type === 'entity.too.large') {
    next(new ApiError(413, 'payload-too-large', 'Request too large')); return;
  }
  if (error?.type === 'encoding.unsupported') {
    next(new ApiError(415, 'unsupported-encoding', 'Unsupported request encoding')); return;
  }
  next(error);
};

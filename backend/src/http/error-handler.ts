import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, notFound, validationError } from './app-error.js';

export const unknownRouteHandler: RequestHandler = (req) => {
  throw notFound(`No route for ${req.method} ${req.path}`);
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const appError = toAppError(error);
  if (appError.status >= 500) {
    // The request logger writes `res.err`, so the cause reaches the log but not the client.
    res.err = error instanceof Error ? error : new Error(String(error));
  }
  res.status(appError.status).json({
    error: { code: appError.code, message: appError.message, details: appError.details },
  });
};

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const status = clientErrorStatus(error);
  return status === undefined
    ? new AppError('INTERNAL_ERROR', 'Something went wrong on our side')
    : validationError([{ path: '', message: describeClientError(error, status) }], status);
}

/** Express and its body parser mark errors caused by the request itself with a 4xx `status`. */
function clientErrorStatus(error: unknown): number | undefined {
  if (!(error instanceof Error) || !('status' in error)) return undefined;
  const { status } = error;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : undefined;
}

function describeClientError(error: unknown, status: number): string {
  if (error instanceof SyntaxError) return 'The body is not valid JSON';
  if (status === 413) return 'The body is too large';
  return 'The request could not be read';
}

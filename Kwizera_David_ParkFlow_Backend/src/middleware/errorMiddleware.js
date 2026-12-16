import { ApiError } from '../utils/apiError.js';

export function notFound(req, res, next) {
  next(new ApiError(404, 'Route not found.'));
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let status = error instanceof ApiError ? error.status : error.status;
  let message = error instanceof ApiError ? error.message : 'An unexpected server error occurred.';

  if (error.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body must contain valid JSON.';
  } else if (error.code === 'ER_DUP_ENTRY') {
    status = 409;
    message = 'A record with the same unique value already exists.';
  }

  if (!Number.isInteger(status) || status < 400 || status > 599) {
    status = 500;
    message = 'An unexpected server error occurred.';
  }

  if (status >= 500) {
    console.error(error);
  }

  const response = { success: false, message };
  if (error instanceof ApiError && error.details) {
    response.errors = error.details;
  }
  return res.status(status).json(response);
}

import multer from 'multer';
import { config } from '../config.js';
import { HttpError } from '../utils/http.js';

export function notFoundApi(_req, _res, next) {
  next(new HttpError(404, 'Endpoint not found'));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    return res
      .status(tooLarge ? 413 : 400)
      .json({ message: tooLarge ? 'Image is too large. Please choose a smaller photo.' : err.message });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message });
  }
  console.error(err);
  res.status(500).json({
    message: config.isProduction ? 'Something went wrong on the server.' : err.message,
  });
}

import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { HttpError } from '../utils/http.js';

const ALLOWED = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

// The file is kept in memory, validated, then saved by utils/storage.js
// (local disk or Firebase Storage).
export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED[ext] && ALLOWED[ext] === file.mimetype) return cb(null, true);
    cb(new HttpError(400, 'Please upload a PNG, JPG, JPEG or WEBP image.'));
  },
}).single('image');

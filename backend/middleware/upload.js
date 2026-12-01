import multer from 'multer';
import path from 'path';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp'
]);

const storage = multer.memoryStorage();

export const uploadDocumentMiddleware = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB max
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      const err = new Error('Only PDF, JPG, PNG, and WEBP files are allowed.');
      err.statusCode = 400;
      return cb(err);
    }
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!['.pdf', '.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
      const err = new Error('Unsupported file extension.');
      err.statusCode = 400;
      return cb(err);
    }
    cb(null, true);
  }
});

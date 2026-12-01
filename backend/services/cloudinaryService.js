import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const LOCAL_VERIFICATIONS_DIR = path.resolve(__dirname, '..', 'uploads', 'verifications');

export function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

export function configureCloudinary() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });
}

export function getSignedCloudinaryUrl(publicId, resourceType = 'image') {
  configureCloudinary();
  return cloudinary.url(publicId, {
    type: 'authenticated',
    resource_type: resourceType,
    sign_url: true,
    secure: true
  });
}

export async function storeVerificationFile(file, entityType) {
  if (!file) {
    return {
      fileName: null,
      fileUrl: null,
      cloudinaryPublicId: null,
      storageMode: 'reference_only'
    };
  }

  if (isCloudinaryConfigured()) {
    configureCloudinary();

    const uploadResult = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `bloodconnect/verifications/${entityType}`,
          resource_type: 'auto',
          type: 'authenticated'
        },
        (error, result) => {
          if (error) return reject(error);
          resolve(result);
        }
      );
      stream.end(file.buffer);
    });

    return {
      fileName: file.originalname,
      fileUrl: uploadResult.secure_url,
      cloudinaryPublicId: uploadResult.public_id,
      storageMode: 'cloudinary'
    };
  }

  if (process.env.VERCEL === '1') {
    const err = new Error(
      'File upload storage requires Cloudinary configuration in serverless production.'
    );
    err.statusCode = 503;
    throw err;
  }

  // Fallback: save to private backend/uploads directory (served ONLY via authenticated admin/owner API)
  await fs.mkdir(LOCAL_VERIFICATIONS_DIR, { recursive: true });
  const ext = path.extname(file.originalname || '').toLowerCase();
  const safeFileName = `${entityType}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const fullPath = path.join(LOCAL_VERIFICATIONS_DIR, safeFileName);
  await fs.writeFile(fullPath, file.buffer);

  return {
    fileName: file.originalname,
    fileUrl: `/api/verifications/files/${safeFileName}`,
    cloudinaryPublicId: null,
    storageMode: 'local_secure'
  };
}

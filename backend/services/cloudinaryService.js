import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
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
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET
    });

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

  // Fallback: save to private backend/uploads directory (served ONLY via authenticated admin/owner API)
  const uploadsDir = path.resolve(process.cwd(), 'uploads', 'verifications');
  await fs.mkdir(uploadsDir, { recursive: true });
  const ext = path.extname(file.originalname || '').toLowerCase();
  const safeFileName = `${entityType}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const fullPath = path.join(uploadsDir, safeFileName);
  await fs.writeFile(fullPath, file.buffer);

  return {
    fileName: file.originalname,
    fileUrl: `/api/verifications/files/${safeFileName}`,
    cloudinaryPublicId: null,
    storageMode: 'local_secure'
  };
}

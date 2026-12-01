import express from 'express';
import path from 'path';
import fs from 'fs/promises';
import VerificationDocument from '../models/VerificationDocument.js';
import { protect } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  LOCAL_VERIFICATIONS_DIR,
  getSignedCloudinaryUrl,
  isCloudinaryConfigured
} from '../services/cloudinaryService.js';

const router = express.Router();

// Secure document access: only the submitter or an administrator may download verification files
router.get(
  '/files/:filename',
  protect,
  asyncHandler(async (req, res) => {
    const safeName = path.basename(req.params.filename);
    const doc = await VerificationDocument.findOne({ fileUrl: `/api/verifications/files/${safeName}` });
    if (!doc) {
      return res.status(404).json({ message: 'Document not found.' });
    }
    const isAdmin = req.user.role === 'admin';
    const isOwner = doc.submittedBy.toString() === req.user._id.toString();
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ message: 'Access denied to verification document.' });
    }

    const fullPath = path.join(LOCAL_VERIFICATIONS_DIR, safeName);
    try {
      await fs.access(fullPath);
    } catch {
      return res.status(404).json({ message: 'Verification file is no longer available on disk.' });
    }
    res.sendFile(fullPath);
  })
);

// Signed redirect for authenticated Cloudinary verification documents
router.get(
  '/:id/download',
  protect,
  asyncHandler(async (req, res) => {
    const doc = await VerificationDocument.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ message: 'Document not found.' });
    }
    const isAdmin = req.user.role === 'admin';
    const isOwner = doc.submittedBy.toString() === req.user._id.toString();
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ message: 'Access denied to verification document.' });
    }

    if (doc.storageMode === 'cloudinary' && doc.cloudinaryPublicId && isCloudinaryConfigured()) {
      const resourceType = (doc.fileName || '').toLowerCase().endsWith('.pdf') ? 'raw' : 'image';
      const signedUrl = getSignedCloudinaryUrl(doc.cloudinaryPublicId, resourceType);
      return res.json({ url: signedUrl });
    }

    return res.json({ url: doc.fileUrl });
  })
);

export default router;

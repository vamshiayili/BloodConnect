import express from 'express';
import path from 'path';
import fs from 'fs/promises';
import VerificationDocument from '../models/VerificationDocument.js';
import { protect } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();

// Secure document access: only the submitter or an administrator may download local verification files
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

    const fullPath = path.resolve(process.cwd(), 'uploads', 'verifications', safeName);
    await fs.access(fullPath);
    res.sendFile(fullPath);
  })
);

export default router;

import mongoose from 'mongoose';

const verificationDocumentSchema = new mongoose.Schema(
  {
    entityType: {
      type: String,
      enum: ['blood_bank', 'hospital'],
      required: true,
      index: true
    },
    entityModel: {
      type: String,
      enum: ['BloodBank', 'Hospital'],
      required: true
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'entityModel',
      required: true,
      index: true
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    documentType: {
      type: String,
      enum: ['license_certificate', 'registration_certificate', 'medical_director_id', 'other'],
      required: true
    },
    documentNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    fileName: {
      type: String,
      trim: true
    },
    fileUrl: {
      type: String,
      trim: true
    },
    cloudinaryPublicId: {
      type: String,
      trim: true
    },
    storageMode: {
      type: String,
      enum: ['cloudinary', 'local_secure', 'reference_only'],
      default: 'reference_only'
    },
    reviewStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reviewedAt: Date,
    reviewNotes: {
      type: String,
      trim: true,
      maxlength: 400
    }
  },
  { timestamps: true }
);

export default mongoose.model('VerificationDocument', verificationDocumentSchema);

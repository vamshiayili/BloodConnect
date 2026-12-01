import mongoose from 'mongoose';

const complaintSchema = new mongoose.Schema(
  {
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    targetType: {
      type: String,
      enum: ['user', 'blood_bank', 'hospital', 'emergency_request', 'platform'],
      default: 'platform'
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },
    category: {
      type: String,
      enum: [
        'suspicious_request',
        'commercial_solicitation',
        'incorrect_inventory',
        'harassment',
        'technical_issue',
        'other'
      ],
      required: true
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },
    status: {
      type: String,
      enum: ['open', 'investigating', 'resolved', 'dismissed'],
      default: 'open',
      index: true
    },
    adminNotes: {
      type: String,
      trim: true,
      maxlength: 500
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    resolvedAt: Date
  },
  { timestamps: true }
);

export default mongoose.model('Complaint', complaintSchema);

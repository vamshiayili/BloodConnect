import mongoose from 'mongoose';
import {
  BLOOD_GROUPS,
  BLOOD_COMPONENTS,
  REQUEST_STATUSES,
  URGENCY_LEVELS
} from '../config/constants.js';

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: REQUEST_STATUSES, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    changedByRole: { type: String },
    note: { type: String, maxlength: 300 },
    timestamp: { type: Date, default: Date.now }
  },
  { _id: false }
);

const donorResponseSchema = new mongoose.Schema(
  {
    donorUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    donorProfile: { type: mongoose.Schema.Types.ObjectId, ref: 'DonorProfile' },
    response: { type: String, enum: ['accepted', 'declined'], required: true },
    medicalDisclaimerAccepted: { type: Boolean, default: false },
    note: { type: String, maxlength: 250 },
    respondedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const bloodBankConfirmationSchema = new mongoose.Schema(
  {
    bloodBank: { type: mongoose.Schema.Types.ObjectId, ref: 'BloodBank', required: true },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'unavailable'],
      default: 'pending'
    },
    confirmedUnits: { type: Number, min: 0, default: 0 },
    confirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, maxlength: 300 },
    respondedAt: { type: Date }
  },
  { _id: false }
);

const emergencyRequestSchema = new mongoose.Schema(
  {
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    requesterRole: {
      type: String,
      enum: ['patient', 'hospital'],
      required: true
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null
    },
    // Minimal non-sensitive identifier only (no sensitive medical history or government IDs)
    patientReferenceLabel: {
      type: String,
      trim: true,
      maxlength: 80
    },
    bloodGroup: {
      type: String,
      enum: BLOOD_GROUPS,
      required: true,
      index: true
    },
    component: {
      type: String,
      enum: BLOOD_COMPONENTS,
      required: true
    },
    unitsRequired: {
      type: Number,
      required: true,
      min: 1,
      max: 20
    },
    urgency: {
      type: String,
      enum: URGENCY_LEVELS,
      default: 'high',
      index: true
    },
    hospitalName: {
      type: String,
      required: [true, 'Hospital name is required'],
      trim: true,
      maxlength: 160
    },
    hospitalAddress: {
      type: String,
      required: [true, 'Hospital location/address is required'],
      trim: true,
      maxlength: 240
    },
    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      index: true
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number],
        required: true,
        default: [78.4867, 17.385]
      }
    },
    contactPhone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 400
    },
    status: {
      type: String,
      enum: REQUEST_STATUSES,
      default: 'Pending',
      index: true
    },
    statusHistory: [statusHistorySchema],
    donorResponses: [donorResponseSchema],
    bloodBankConfirmations: [bloodBankConfirmationSchema],
    fulfilledByBloodBank: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BloodBank',
      default: null
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 300
    },
    duplicateWarningFlag: {
      type: Boolean,
      default: false
    },
    suspiciousFlag: {
      type: Boolean,
      default: false
    },
    suspiciousReason: {
      type: String,
      trim: true,
      maxlength: 300
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 48 * 60 * 60 * 1000)
    }
  },
  { timestamps: true }
);

emergencyRequestSchema.index({ location: '2dsphere' });
emergencyRequestSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('EmergencyRequest', emergencyRequestSchema);

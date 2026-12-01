import mongoose from 'mongoose';
import { BLOOD_GROUPS, BLOOD_COMPONENTS } from '../config/constants.js';

const donationRecordSchema = new mongoose.Schema(
  {
    donorUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    donorProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DonorProfile'
    },
    bloodBank: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BloodBank',
      default: null
    },
    bloodBankName: {
      type: String,
      trim: true,
      maxlength: 160
    },
    emergencyRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EmergencyRequest',
      default: null
    },
    bloodGroup: {
      type: String,
      enum: BLOOD_GROUPS,
      required: true
    },
    component: {
      type: String,
      enum: BLOOD_COMPONENTS,
      default: 'Whole Blood'
    },
    unitsDonated: {
      type: Number,
      default: 1,
      min: 1,
      max: 2
    },
    donationDate: {
      type: Date,
      required: true,
      default: Date.now
    },
    verificationStatus: {
      type: String,
      enum: ['self_logged', 'verified_by_blood_bank'],
      default: 'self_logged'
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 300
    }
  },
  { timestamps: true }
);

export default mongoose.model('DonationRecord', donationRecordSchema);

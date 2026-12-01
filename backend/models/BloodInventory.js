import mongoose from 'mongoose';
import { BLOOD_GROUPS, BLOOD_COMPONENTS } from '../config/constants.js';

const bloodInventorySchema = new mongoose.Schema(
  {
    bloodBank: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BloodBank',
      required: true,
      index: true
    },
    bloodGroup: {
      type: String,
      enum: BLOOD_GROUPS,
      required: true
    },
    component: {
      type: String,
      enum: BLOOD_COMPONENTS,
      required: true
    },
    unitsAvailable: {
      type: Number,
      required: true,
      min: 0,
      max: 10000,
      default: 0
    },
    unitsReserved: {
      type: Number,
      min: 0,
      max: 10000,
      default: 0
    },
    lastUpdatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    lastUpdatedAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

bloodInventorySchema.index({ bloodBank: 1, bloodGroup: 1, component: 1 }, { unique: true });

export default mongoose.model('BloodInventory', bloodInventorySchema);

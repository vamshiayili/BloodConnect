import mongoose from 'mongoose';
import { BLOOD_GROUPS } from '../config/constants.js';

const donorProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    bloodGroup: {
      type: String,
      enum: BLOOD_GROUPS,
      required: true,
      index: true
    },
    isAvailable: {
      type: Boolean,
      default: false,
      index: true
    },
    willingnessAcknowledged: {
      type: Boolean,
      default: false
    },
    lastDonationDate: {
      type: Date,
      default: null
    },
    city: {
      type: String,
      trim: true,
      maxlength: 80,
      index: true
    },
    state: {
      type: String,
      trim: true,
      maxlength: 80
    },
    // Only coarse area/locality is stored; exact residential address is never stored or exposed
    addressArea: {
      type: String,
      trim: true,
      maxlength: 120
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        default: [78.4867, 17.385],
        validate: {
          validator: (coords) =>
            Array.isArray(coords) &&
            coords.length === 2 &&
            coords[0] >= -180 &&
            coords[0] <= 180 &&
            coords[1] >= -90 &&
            coords[1] <= 90,
          message: 'Coordinates must be [longitude, latitude]'
        }
      }
    },
    serviceRadiusKm: {
      type: Number,
      default: 15,
      min: 1,
      max: 100
    },
    privacySettings: {
      consentToLocationSearch: {
        type: Boolean,
        default: false
      },
      showApproximateLocation: {
        type: Boolean,
        default: true
      },
      sharePhoneOnMatch: {
        type: Boolean,
        default: false
      }
    },
    totalDonationsLogged: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  { timestamps: true }
);

donorProfileSchema.index({ location: '2dsphere' });
donorProfileSchema.index({ bloodGroup: 1, isAvailable: 1 });

export default mongoose.model('DonorProfile', donorProfileSchema);

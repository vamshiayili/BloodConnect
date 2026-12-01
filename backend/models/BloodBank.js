import mongoose from 'mongoose';

const bloodBankSchema = new mongoose.Schema(
  {
    ownerUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    staffUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    name: {
      type: String,
      required: [true, 'Blood bank name is required'],
      trim: true,
      maxlength: 150
    },
    licenseNumber: {
      type: String,
      required: [true, 'License number is required'],
      unique: true,
      trim: true,
      maxlength: 80
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    phone: {
      type: String,
      required: true,
      trim: true
    },
    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 250
    },
    city: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    state: {
      type: String,
      required: true,
      trim: true
    },
    pincode: {
      type: String,
      trim: true,
      maxlength: 15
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
    verificationStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'suspended'],
      default: 'pending',
      index: true
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    verifiedAt: Date,
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 400
    },
    operatingHours: {
      type: String,
      default: '24x7 Emergency Service'
    },
    is24Hours: {
      type: Boolean,
      default: true
    },
    lastInventoryUpdatedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

bloodBankSchema.index({ location: '2dsphere' });

export default mongoose.model('BloodBank', bloodBankSchema);

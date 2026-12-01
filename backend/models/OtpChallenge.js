import mongoose from 'mongoose';

const otpChallengeSchema = new mongoose.Schema(
  {
    channel: {
      type: String,
      enum: ['email', 'phone'],
      required: true,
      index: true
    },
    target: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    otpHash: {
      type: String,
      required: true
    },
    expiresAt: {
      type: Date,
      required: true
    },
    resendAvailableAt: {
      type: Date,
      required: true
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0
    },
    maxAttempts: {
      type: Number,
      default: 5,
      min: 1
    },
    invalidated: {
      type: Boolean,
      default: false,
      index: true
    },
    consumedAt: {
      type: Date,
      default: null
    },
    verifiedTokenHash: {
      type: String,
      default: null
    },
    verifiedExpiresAt: {
      type: Date,
      default: null
    },
    ttlCleanupAt: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 60 * 1000)
    }
  },
  { timestamps: true }
);

otpChallengeSchema.index({ channel: 1, target: 1, createdAt: -1 });
otpChallengeSchema.index({ ttlCleanupAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('OtpChallenge', otpChallengeSchema);

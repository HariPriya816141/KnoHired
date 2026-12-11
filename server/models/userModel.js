const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  tokenVersion: { type: Number, default: 0 },
  // Existing documents default to legacy without claiming that their email was verified.
  verificationStatus: { type: String, enum: ["legacy", "pending", "verified"], default: "legacy" },
  emailVerified: { type: Boolean, default: false },
  emailVerificationTokenHash: { type: String, select: false, index: true },
  emailVerificationExpiresAt: { type: Date, select: false },
  emailVerificationLastSentAt: { type: Date, select: false },
  passwordResetTokenHash: { type: String, select: false, index: true },
  passwordResetExpiresAt: { type: Date, select: false },
  passwordResetLastRequestedAt: { type: Date, select: false },
}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);

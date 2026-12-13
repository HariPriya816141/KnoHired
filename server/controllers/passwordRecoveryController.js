const bcrypt = require("bcryptjs");
const User = require("../models/userModel");
const { validatePassword } = require("../utils/passwordPolicy");
const { createSecureToken, hashToken } = require("../utils/secureToken");
const { sendPasswordResetEmail } = require("../services/emailService");

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const RESET_REQUEST_COOLDOWN_MS = 60 * 1000;
const GENERIC_FORGOT_MESSAGE = "If an account matches that email, we'll attempt to send a password reset link.";

function logEmailFailure(error) {
  console.error("Password reset email could not be sent.", error?.name || "unknown error");
}

const forgotPassword = async (req, res) => {
  const genericResponse = () => res.status(202).json({ success: true, message: GENERIC_FORGOT_MESSAGE });
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return genericResponse();

    const now = Date.now();
    const { token, tokenHash } = createSecureToken();
    const user = await User.findOneAndUpdate(
      {
        email,
        $or: [
          { passwordResetLastRequestedAt: { $exists: false } },
          { passwordResetLastRequestedAt: null },
          { passwordResetLastRequestedAt: { $lte: new Date(now - RESET_REQUEST_COOLDOWN_MS) } },
        ],
      },
      {
        $set: {
          passwordResetTokenHash: tokenHash,
          passwordResetExpiresAt: new Date(now + RESET_TOKEN_TTL_MS),
          passwordResetLastRequestedAt: new Date(now),
        },
      },
      { returnDocument: "after", runValidators: true }
    );
    if (!user) return genericResponse();

    try {
      await sendPasswordResetEmail({ to: user.email, name: user.name, token });
    } catch (error) {
      logEmailFailure(error);
    }
    return genericResponse();
  } catch (error) {
    console.error("Password recovery request failed:", error?.name || "unknown error");
    return genericResponse();
  }
};

const resetPassword = async (req, res) => {
  const invalidTokenResponse = () => res.status(400).json({ success: false, message: "This password reset link is invalid or expired." });
  try {
    const { token, password } = req.body || {};
    const passwordError = validatePassword(password);
    if (passwordError) return res.status(400).json({ success: false, message: passwordError });
    if (typeof token !== "string" || token.length < 32 || token.length > 128) return invalidTokenResponse();

    const tokenHash = hashToken(token);
    const now = new Date();
    const matchingUser = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: now },
    }).select("_id");
    if (!matchingUser) return invalidTokenResponse();

    const passwordHash = await bcrypt.hash(password, 12);
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: matchingUser._id,
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { $gt: new Date() },
      },
      {
        $set: { passwordHash },
        $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
        $inc: { tokenVersion: 1 },
      },
      { returnDocument: "after", runValidators: true }
    );
    if (!updatedUser) return invalidTokenResponse();
    return res.json({ success: true, message: "Your password has been reset. Sign in with your new password." });
  } catch (error) {
    console.error("Password reset failed:", error?.name || "unknown error");
    return res.status(500).json({ success: false, message: "Unable to reset your password right now." });
  }
};

module.exports = { forgotPassword, resetPassword };
